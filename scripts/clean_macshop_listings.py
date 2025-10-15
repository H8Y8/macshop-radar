"""Clean raw MacShop scraper output into structured JSON lines.

Reads the `data/macshop_2500_4017.json` style array produced by
`ptt_macshop_scraper.py` and emits a JSON Lines file with cleaned
fields ready for downstream parsing / AI extraction.

Highlights per requirements in mac_shop_radar_summary_brd_prd（最終版_v_1_）.md:
- Extract raw header metadata (author, title, time) and normalise timestamps.
- Strip signatures / system footers / push comments from the article body.
- Surface hints for post intent, category, price candidates, and image links.
"""

from __future__ import annotations

import argparse
import json
import logging
import pathlib
import re
from collections import Counter
from dataclasses import dataclass
from datetime import datetime
from typing import Iterable, Optional

from zoneinfo import ZoneInfo


TPE_TZ = ZoneInfo("Asia/Taipei")
HEADER_KEYS = {"作者", "看板", "標題", "時間"}
INTENT_MAP = {
    "販售": "sale",
    "售": "sale",
    "徵求": "wanted",
    "徵": "wanted",
}
CATEGORY_HINTS = {
    "iphone": "iphone",
    "ipad": "ipad",
    "macbook": "mac",
    "mac mini": "mac",
    "imac": "mac",
    "mac": "mac",
    "watch": "watch",
    "airpods": "airpods",
    "airpod": "airpods",
    "homepod": "airpods",
}


@dataclass
class CleanListing:
    post_url: str
    post_id: str
    title: str
    author: str
    post_time_iso: Optional[str]
    raw_header: dict[str, str]
    clean_body: str
    image_urls: list[str]
    post_intent_hint: Optional[str]
    category_hint: Optional[str]
    price_candidates: list[int]
    price_twd: Optional[int]


def parse_arguments(argv: Optional[Iterable[str]] = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Clean PTT MacShop listings JSON")
    parser.add_argument(
        "--input",
        type=pathlib.Path,
        default=pathlib.Path("data/macshop_2500_4017.json"),
        help="Path to the raw JSON file produced by the scraper",
    )
    parser.add_argument(
        "--output",
        type=pathlib.Path,
        default=pathlib.Path("data/macshop_2500_4017_clean.jsonl"),
        help="Path to write cleaned JSON lines",
    )
    return parser.parse_args(list(argv) if argv is not None else None)


def ensure_output_dir(path: pathlib.Path) -> None:
    if not path.parent.exists():
        path.parent.mkdir(parents=True, exist_ok=True)


def load_raw_entries(path: pathlib.Path) -> list[dict]:
    logging.info("Loading raw entries from %s", path)
    with path.open("r", encoding="utf-8") as handle:
        data = json.load(handle)
    logging.info("Loaded %d entries", len(data))
    return data


def split_header_and_body(content: str) -> tuple[dict[str, str], list[str]]:
    lines = content.splitlines()
    header: dict[str, str] = {}
    idx = 0
    while idx < len(lines):
        key = lines[idx].strip()
        if key in HEADER_KEYS and idx + 1 < len(lines):
            header[key] = lines[idx + 1].strip()
            idx += 2
            continue
        # Stop when encountering the first non-header marker.
        break
    body_lines = [line.rstrip() for line in lines[idx:]]
    return header, body_lines


SIGNATURE_MARKERS = {"--", "Sent from"}
PUSH_PREFIXES = ("推", "→", "噓")


def is_multi_item_listing(body_lines: list[str]) -> bool:
    numeric_items = 0
    for line in body_lines:
        stripped = line.strip()
        if not stripped:
            continue
        if re.match(r"^\d+\s*[\.|．]", stripped):
            numeric_items += 1
            if numeric_items >= 2:
                return True
        lower = stripped.lower()
        if re.search(r"\b1\.\s", lower) and re.search(r"\b2\.\s", lower):
            return True
    return False


def strip_meta_lines(body_lines: list[str]) -> list[str]:
    cleaned: list[str] = []
    for line in body_lines:
        stripped = line.strip()
        if stripped == "":
            cleaned.append("")
            continue
        if stripped in SIGNATURE_MARKERS or stripped.startswith("Sent from"):
            break
        if stripped.startswith("※ "):
            break
        if stripped.startswith(PUSH_PREFIXES):
            continue
        cleaned.append(stripped)
    return cleaned


def extract_image_urls(lines: list[str]) -> list[str]:
    urls = []
    for line in lines:
        matches = re.findall(r"https?://\S+", line)
        urls.extend(matches)
    # Keep unique order
    seen = set()
    unique: list[str] = []
    for url in urls:
        if url not in seen:
            seen.add(url)
            unique.append(url)
    return unique


PRICE_KEYWORDS = ("售價", "交易價格", "價格")
PRICE_PATTERN = re.compile(r"(?:" + "|".join(PRICE_KEYWORDS) + r")\s*([\d.,]+(?:\.?[\dkK]|[萬千百]))", re.IGNORECASE)
ALT_PRICE_PATTERN = re.compile(r"([\d.,]+)(?:\s*)(k|K|萬|千|百)")
SALE_KEYWORDS = tuple(list(PRICE_KEYWORDS) + ["NT", "元"])
SALE_HEADERS = {"[售價]", "售價", "售價:", "售價：", "[交易價格]", "交易價格", "交易價格:", "交易價格："}
GENERIC_NUMBER = re.compile(r"([0-9][0-9,]{3,})")


def normalise_price_token(token: str) -> Optional[int]:
    token = token.replace(",", "").strip().lower()
    multiplier = 1
    if token.endswith("k"):
        multiplier = 1000
        token = token[:-1]
    elif token.endswith("萬"):
        multiplier = 10000
        token = token[:-1]
    elif token.endswith("千"):
        multiplier = 1000
        token = token[:-1]
    elif token.endswith("百"):
        multiplier = 100
        token = token[:-1]

    try:
        value = float(token)
    except ValueError:
        return None
    price = int(round(value * multiplier))
    return price if price > 0 else None


def extract_price_candidates(lines: list[str]) -> list[int]:
    candidates: list[int] = []
    seen: set[int] = set()

    def add_candidate(value: Optional[int]) -> None:
        if value is None or value <= 50 or value in seen:
            return
        seen.add(value)
        candidates.append(value)

    in_sale_block = False
    for idx, line in enumerate(lines):
        stripped = line.strip()
        lower = stripped.lower()

        if not in_sale_block:
            if any(keyword in lower for keyword in PRICE_KEYWORDS):
                in_sale_block = True
            else:
                continue
        else:
            if lower.startswith("[") and "售價" not in lower:
                break
            if lower.startswith("交易") or lower.startswith("[交易"):
                break
            if lower.startswith("聯絡") or lower.startswith("連絡") or lower.startswith("[聯絡"):
                break
            if lower.startswith("商品照") or lower.startswith("[商品"):
                break

        match = PRICE_PATTERN.search(line)
        if match:
            add_candidate(normalise_price_token(match.group(1)))
            continue

        if any(keyword in line for keyword in SALE_KEYWORDS):
            alt_match = ALT_PRICE_PATTERN.search(line)
            if alt_match:
                add_candidate(normalise_price_token("".join(alt_match.groups())))
            for raw in GENERIC_NUMBER.findall(line):
                add_candidate(int(raw.replace(",", "")))
            continue

        if stripped in SALE_HEADERS and idx + 1 < len(lines):
            next_line = lines[idx + 1].strip()
            price = normalise_price_token(next_line)
            if price:
                add_candidate(price)
                continue
            alt_match = ALT_PRICE_PATTERN.search(next_line)
            if alt_match:
                add_candidate(normalise_price_token("".join(alt_match.groups())))

        if in_sale_block and stripped.isdigit():
            add_candidate(int(stripped))

        if in_sale_block and re.match(r"^[0-9][0-9,]*\s*(元|塊|$)", stripped):
            number = re.match(r"^[0-9][0-9,]*", stripped)
            if number:
                add_candidate(int(number.group(0).replace(",", "")))

    return candidates


def detect_intent(title: str) -> Optional[str]:
    for keyword, mapped in INTENT_MAP.items():
        if keyword in title:
            return mapped
    return None


def detect_category(title: str) -> Optional[str]:
    lower = title.lower()
    for keyword, category in CATEGORY_HINTS.items():
        if keyword in lower:
            return category
    return None


def normalise_timestamp(header: dict[str, str]) -> Optional[str]:
    raw_time = header.get("時間")
    if not raw_time:
        return None
    raw_time = raw_time.replace("  ", " ").strip()
    try:
        dt = datetime.strptime(raw_time, "%a %b %d %H:%M:%S %Y")
    except ValueError:
        logging.debug("Failed to parse timestamp: %s", raw_time)
        return None
    dt = dt.replace(tzinfo=TPE_TZ)
    return dt.astimezone(ZoneInfo("UTC")).isoformat()


def clean_listing(entry: dict) -> CleanListing:
    header, body_lines = split_header_and_body(entry["content"])
    cleaned_body_lines = strip_meta_lines(body_lines)
    if is_multi_item_listing(cleaned_body_lines):
        return CleanListing(
            post_url=entry["url"],
            post_id=entry["post_id"],
            title=entry["title"],
            author=entry["author"],
            post_time_iso=normalise_timestamp(header),
            raw_header=header,
            clean_body="",
            image_urls=[],
            post_intent_hint=detect_intent(entry["title"]),
            category_hint=detect_category(entry["title"]),
            price_candidates=[],
            price_twd=None,
        )
    image_urls = extract_image_urls(cleaned_body_lines)
    body_without_urls = [line for line in cleaned_body_lines if "http" not in line]
    clean_body = "\n".join(line for line in body_without_urls if line)
    price_candidates = extract_price_candidates(cleaned_body_lines)
    primary_price = price_candidates[0] if price_candidates else None

    return CleanListing(
        post_url=entry["url"],
        post_id=entry["post_id"],
        title=entry["title"],
        author=entry["author"],
        post_time_iso=normalise_timestamp(header),
        raw_header=header,
        clean_body=clean_body,
        image_urls=image_urls,
        post_intent_hint=detect_intent(entry["title"]),
        category_hint=detect_category(entry["title"]),
        price_candidates=price_candidates,
        price_twd=primary_price,
    )


def write_cleaned(entries: list[dict], output_path: pathlib.Path) -> Counter:
    ensure_output_dir(output_path)
    intent_counts: Counter[str] = Counter()
    with output_path.open("w", encoding="utf-8") as handle:
        for entry in entries:
            cleaned = clean_listing(entry)
            if cleaned.post_intent_hint:
                intent_counts[cleaned.post_intent_hint] += 1
            payload = {
                "post_url": cleaned.post_url,
                "post_id": cleaned.post_id,
                "title": cleaned.title,
                "author": cleaned.author,
                "post_time_iso": cleaned.post_time_iso,
                "raw_header": cleaned.raw_header,
                "clean_body": cleaned.clean_body,
                "image_urls": cleaned.image_urls,
                "post_intent_hint": cleaned.post_intent_hint,
                "category_hint": cleaned.category_hint,
                "price_candidates": cleaned.price_candidates,
                "price_twd": cleaned.price_twd,
            }
            handle.write(json.dumps(payload, ensure_ascii=False))
            handle.write("\n")
    return intent_counts


def main(argv: Optional[Iterable[str]] = None) -> int:
    args = parse_arguments(argv)
    logging.basicConfig(level=logging.INFO, format="%(levelname)s: %(message)s")

    if not args.input.exists():
        logging.error("Input file %s not found", args.input)
        return 1

    raw_entries = load_raw_entries(args.input)
    intent_counts = write_cleaned(raw_entries, args.output)
    logging.info("Wrote cleaned data to %s", args.output)
    if intent_counts:
        logging.info("Intent hints: %s", dict(intent_counts))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
