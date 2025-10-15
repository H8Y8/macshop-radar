"""Normalize cleaned MacShop listings against Apple Taiwan product catalog.

Inputs:
- apple_tw_2015-2025-10-03.json : product metadata (model, capacities, colors)
- data/macshop_2500_4017_clean.jsonl : cleaned listings produced earlier

Outputs:
- data/macshop_2500_4017_normalized.jsonl : listings enriched with catalog data

For each listing we attempt to:
- Match the product to a canonical Apple catalog entry based on title/body.
- Extract capacity information (including unit conversions like 2.5k, 3萬).
- Map colors to catalog colours when possible.
- Build the normalized key structure required by the data model.
"""

from __future__ import annotations

import argparse
import json
import logging
import pathlib
import re
from collections import defaultdict
from dataclasses import dataclass
from difflib import SequenceMatcher
from typing import Iterable, Optional


CANONICAL_REMOVE = re.compile(r"[\s\-_/()（）·•、]+")
CAPACITY_PATTERN = re.compile(r"(\d+(?:\.\d+)?)\s*(tb|t|gb|g)", re.IGNORECASE)
CATALOG_CAPACITY_PATTERN = re.compile(r"(\d+(?:\.\d+)?)\s*(tb|gb)", re.IGNORECASE)
INCH_PATTERN = re.compile(r"(\d+(?:\.\d+)?)\s*-inch", re.IGNORECASE)
INCH_QUOTE_PATTERN = re.compile(r"(\d+(?:\.\d+)?)\"", re.IGNORECASE)
SEGMENT_SPLIT_RE = re.compile(r"[／/、,，;；\n]+")

CATEGORY_HINTS = {
    "iphone": "iphone",
    "ipad": "ipad",
    "macbook": "mac",
    "mac mini": "mac",
    "macmini": "mac",
    "imac": "mac",
    "mac studio": "mac",
    "macstudio": "mac",
    "mac pro": "mac",
    "macpro": "mac",
    "apple watch": "watch",
    "watch": "watch",
    "ultra": "watch",
    "airpods": "airpods",
    "airpod": "airpods",
    "homepod": "homepod",
    "homepod mini": "homepod",
    "apple tv": "appletv",
    "appletv": "appletv",
    "tv 4k": "appletv",
    "display": "displays",
    "studio display": "displays",
    "pro display": "displays",
}

CHINESE_NUMERAL_MAP = {
    1: "一",
    2: "二",
    3: "三",
    4: "四",
    5: "五",
    6: "六",
    7: "七",
    8: "八",
    9: "九",
    10: "十",
}


def canonicalize(text: str) -> str:
    return CANONICAL_REMOVE.sub("", text).lower()


def to_chinese_numeral(number: int) -> Optional[str]:
    return CHINESE_NUMERAL_MAP.get(number)


def extract_candidate_segments(text: str) -> list[str]:
    segments = [text]
    segments.extend(seg.strip() for seg in SEGMENT_SPLIT_RE.split(text) if seg.strip())
    # preserve order while removing duplicates
    seen = set()
    unique_segments = []
    for segment in segments:
        if segment not in seen:
            seen.add(segment)
            unique_segments.append(segment)
    return unique_segments


def infer_category(text: str, existing_hint: Optional[str]) -> Optional[str]:
    if existing_hint:
        return existing_hint
    lower = text.lower()
    for keyword, category in CATEGORY_HINTS.items():
        if keyword in lower:
            return category
    return None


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


def parse_catalog_capacity(label: str) -> Optional[int]:
    match = CATALOG_CAPACITY_PATTERN.search(label)
    if not match:
        return None
    value = float(match.group(1))
    unit = match.group(2).lower()
    if unit == "tb":
        value *= 1024
    return int(round(value))


def parse_capacity_from_text(text: str) -> Optional[int]:
    for match in CAPACITY_PATTERN.finditer(text):
        value = float(match.group(1))
        unit = match.group(2).lower()
        if unit in {"tb", "t"}:
            value *= 1024
        # guard against tiny values like 5g that are likely weights
        if value < 8:
            continue
        return int(round(value))
    return None


def build_color_variants(color: str) -> set[str]:
    variants = {canonicalize(color)}
    trimmed = color.strip()
    if trimmed.endswith("色"):
        variants.add(canonicalize(trimmed[:-1]))
    variants.add(canonicalize(trimmed.replace("色", "")))
    # space-insensitive simple lower-case version
    variants.add(trimmed.lower().replace(" ", ""))
    return {v for v in variants if v}


def generate_aliases(entry: "CatalogEntry") -> set[str]:
    aliases: set[str] = set()
    product = entry.product
    aliases.add(product)
    normalized_parentheses = product.replace("（", "(").replace("）", ")")
    aliases.add(normalized_parentheses)
    aliases.add(re.sub(r"\s*\(.*?\)", "", normalized_parentheses).strip())
    aliases.add(product.lower())

    product_lower = product.lower()

    if entry.category == "airpods":
        match = re.search(r"\((\d+)(?:st|nd|rd|th) generation", product_lower)
        if match:
            number = match.group(1)
            num_int = int(number)
            cn = to_chinese_numeral(num_int)
            for prefix in ("airpods", "airpod"):
                aliases.add(f"{prefix} {number}")
                aliases.add(f"{prefix}{number}")
                aliases.add(f"{prefix} 第{number}代")
                if cn:
                    aliases.add(f"{prefix} 第{cn}代")
        if "pro" in product_lower:
            aliases.add("airpods pro")
            if "usb-c" in product_lower:
                aliases.add("airpods pro usb-c")
            if "lightning" in product_lower:
                aliases.add("airpods pro lightning")
        if "max" in product_lower:
            aliases.add("airpods max")
        aliases.add("airpods")
    elif entry.category == "watch":
        match = re.search(r"series\s+(\d+)", product_lower)
        if match:
            number = match.group(1)
            num_int = int(number)
            cn = to_chinese_numeral(num_int)
            aliases.add(f"apple watch series {number}")
            aliases.add(f"apple watch s{number}")
            aliases.add(f"watch s{number}")
            if cn:
                aliases.add(f"apple watch 第{cn}代")
        if "ultra" in product_lower:
            aliases.add("apple watch ultra")
            match = re.search(r"ultra\s*(\d+)", product_lower)
            if match:
                number = match.group(1)
                aliases.add(f"ultra {number}")
                aliases.add(f"apple watch ultra {number}")
    elif entry.category in {"ipad", "mac"}:
        match = INCH_PATTERN.search(product)
        if not match:
            match = INCH_QUOTE_PATTERN.search(product)
        if match:
            size = match.group(1)
            aliases.add(product.replace(match.group(0), f"{size}吋"))
            base_name = re.sub(r"\s*\(.*?\)", "", product).strip()
            clean_base = base_name.replace('"', '')
            aliases.add(f"{clean_base} {size}吋")
            aliases.add(f"{clean_base} {size}")
            aliases.add(f"{clean_base}{size}")
        year_match = re.search(r"(20\d{2})", product)
        if year_match:
            year = year_match.group(1)
            base = re.sub(r"\s*\(.*?\)", "", product).strip()
            aliases.add(f"{base} {year}")
        aliases.add(product.replace("-inch", "吋"))
        aliases.add(product_lower.replace("inch", "吋"))
    elif entry.category == "homepod":
        aliases.add("homepod")
        aliases.add("homepod mini")
    elif entry.category == "appletv":
        aliases.add("apple tv")
        aliases.add("apple tv 4k")
    elif entry.category == "displays":
        aliases.add("studio display")
        aliases.add("pro display xdr")

    aliases = {alias.strip() for alias in aliases if alias and alias.strip()}
    return aliases


def build_alias_structures(
    entries: list["CatalogEntry"],
) -> tuple[dict[str, list[tuple[str, "CatalogEntry", int]]], list[tuple[str, "CatalogEntry", int]]]:
    alias_by_category: dict[str, list[tuple[str, CatalogEntry, int]]] = defaultdict(list)
    alias_all: list[tuple[str, CatalogEntry, int]] = []
    seen: set[tuple[str, str]] = set()
    for entry in entries:
        for alias in generate_aliases(entry):
            alias_norm = canonicalize(alias)
            if not alias_norm:
                continue
            key = (alias_norm, entry.product)
            if key in seen:
                continue
            seen.add(key)
            item = (alias_norm, entry, len(alias_norm))
            alias_by_category[entry.category].append(item)
            alias_all.append(item)
    return alias_by_category, alias_all


@dataclass
class CatalogEntry:
    category: str
    product: str
    model_number: str
    capacities: list[str]
    colors: list[str]
    capacity_lookup: dict[int, str]
    color_lookup: dict[str, str]
    product_norm: str


def load_catalog(catalog_path: pathlib.Path) -> list[CatalogEntry]:
    mapping = {
        "iPhone": "iphone",
        "iPad": "ipad",
        "MacBook": "mac",
        "AppleWatch": "watch",
        "AirPods": "airpods",
        "iMac": "mac",
        "MacMini": "mac",
        "MacStudio": "mac",
        "MacPro": "mac",
        "HomePod": "homepod",
        "AppleTV": "appletv",
        "Displays": "displays",
    }
    with catalog_path.open("r", encoding="utf-8") as handle:
        catalog_raw = json.load(handle)

    entries: list[CatalogEntry] = []
    for raw_key, category in mapping.items():
        products = catalog_raw.get(raw_key, [])
        for product in products:
            capacities = product.get("capacities", [])
            capacity_lookup = {}
            for cap in capacities:
                gb_value = parse_catalog_capacity(cap)
                if gb_value:
                    capacity_lookup[gb_value] = cap
            colors = product.get("colors", [])
            color_lookup: dict[str, str] = {}
            for color in colors:
                for variant in build_color_variants(color):
                    color_lookup[variant] = color
            entries.append(
                CatalogEntry(
                    category=category,
                    product=product["product"],
                    model_number=product.get("model_number", ""),
                    capacities=capacities,
                    colors=colors,
                    capacity_lookup=capacity_lookup,
                    color_lookup=color_lookup,
                    product_norm=canonicalize(product["product"]),
                )
            )
    return entries


def choose_product_entry(
    entries: list[CatalogEntry],
    alias_by_category: dict[str, list[tuple[str, CatalogEntry, int]]],
    alias_all: list[tuple[str, CatalogEntry, int]],
    text: str,
    category_hint: Optional[str],
) -> Optional[CatalogEntry]:
    segments = extract_candidate_segments(text)
    segments_norm = [(segment, canonicalize(segment)) for segment in segments if segment]
    if not segments_norm:
        return None

    categories_to_consider = []
    if category_hint:
        categories_to_consider.append(category_hint)
    for cat in ("iphone", "ipad", "mac", "watch", "airpods", "homepod", "appletv", "displays"):
        if cat not in categories_to_consider:
            categories_to_consider.append(cat)
    categories_to_consider.append(None)  # full fallback

    best_entry: Optional[CatalogEntry] = None
    best_score: float = 0.0

    def evaluate_aliases(
        alias_iterable: list[tuple[str, CatalogEntry, int]],
        category_preference: Optional[str],
    ) -> None:
        nonlocal best_entry, best_score
        for alias_norm, entry, alias_len in alias_iterable:
            for segment, seg_norm in segments_norm:
                if not seg_norm:
                    continue
                if alias_norm in seg_norm:
                    ratio = 1.0
                else:
                    ratio = SequenceMatcher(None, seg_norm, alias_norm).ratio()
                    if ratio < 0.82:
                        continue
                score = ratio * 100 + alias_len
                if category_hint and entry.category == category_hint:
                    score += 15
                if category_preference and entry.category == category_preference:
                    score += 5
                if segment == segments_norm[0][0]:
                    score += 2
                if score > best_score:
                    best_score = score
                    best_entry = entry
                break  # stop checking remaining segments for this alias once matched

    for category in categories_to_consider:
        if category:
            alias_iterable = alias_by_category.get(category)
            if not alias_iterable:
                continue
            evaluate_aliases(alias_iterable, category)
            if best_entry:
                break
        else:
            evaluate_aliases(alias_all, None)
            if best_entry:
                break

    if best_entry:
        return best_entry

    # fallback to simple product_norm contains logic
    text_norm = segments_norm[0][1]
    candidates: list[tuple[int, CatalogEntry]] = []
    prioritized_categories = []
    if category_hint:
        prioritized_categories.append(category_hint)
    prioritized_categories.append(None)

    for category in prioritized_categories:
        for entry in entries:
            if category and entry.category != category:
                continue
            if entry.product_norm and entry.product_norm in text_norm:
                candidates.append((len(entry.product_norm), entry))
        if candidates:
            break

    if not candidates:
        return None
    candidates.sort(key=lambda item: item[0], reverse=True)
    return candidates[0][1]


def detect_color(text: str, entry: CatalogEntry) -> Optional[str]:
    text_norm = canonicalize(text)
    for variant, color in entry.color_lookup.items():
        if variant and variant in text_norm:
            return color
    return None


def build_normalized_key(
    category: Optional[str], product: Optional[str], capacity_gb: Optional[int]
) -> Optional[str]:
    if not product or not category:
        return None
    if category == "iphone" and capacity_gb:
        return f"iphone::{product}::{capacity_gb}"
    if category in {"ipad", "watch"}:
        return f"{category}::{product}"
    if category == "mac":
        return f"mac::{product}"
    return None


def process_listings(
    input_path: pathlib.Path,
    output_path: pathlib.Path,
    catalog_entries: list[CatalogEntry],
    alias_by_category: dict[str, list[tuple[str, CatalogEntry, int]]],
    alias_all: list[tuple[str, CatalogEntry, int]],
) -> None:
    ensure_output_dir(output_path)
    total = 0
    matched = 0
    with input_path.open("r", encoding="utf-8") as in_handle, output_path.open(
        "w", encoding="utf-8"
    ) as out_handle:
        for line in in_handle:
            if not line.strip():
                continue
            record = json.loads(line)
            combined_text = " ".join(
                filter(None, [record.get("title", ""), record.get("clean_body", "")])
            )
            category_hint = infer_category(combined_text, record.get("category_hint"))
            entry = choose_product_entry(
                catalog_entries,
                alias_by_category,
                alias_all,
                combined_text,
                category_hint,
            )

            capacity_gb = None
            capacity_label = None
            color_name = None
            normalized_category = entry.category if entry else category_hint
            if entry:
                matched += 1
                capacity_gb = parse_capacity_from_text(combined_text)
                if capacity_gb and entry.capacity_lookup:
                    capacity_label = entry.capacity_lookup.get(capacity_gb)
                    if not capacity_label:
                        # Try fuzzy match +/- 1GB to account for rounding (e.g. TB conversions)
                        capacity_label = entry.capacity_lookup.get(capacity_gb - 1) or entry.capacity_lookup.get(capacity_gb + 1)
                color_name = detect_color(combined_text, entry)
            else:
                capacity_gb = parse_capacity_from_text(combined_text)

            normalized_key = build_normalized_key(
                normalized_category, entry.product if entry else None, capacity_gb
            )

            payload = {
                "post_url": record.get("post_url"),
                "post_id": record.get("post_id"),
                "title": record.get("title"),
                "author": record.get("author"),
                "post_time_iso": record.get("post_time_iso"),
                "price_twd": record.get("price_twd"),
                "price_candidates": record.get("price_candidates", []),
                "category": normalized_category,
                "product_name": entry.product if entry else None,
                "model_number": entry.model_number if entry else None,
                "capacity_gb": capacity_gb,
                "capacity_label": capacity_label,
                "color_name": color_name,
                "normalized_key": normalized_key,
                "matched_catalog": bool(entry),
            }
            out_handle.write(json.dumps(payload, ensure_ascii=False))
            out_handle.write("\n")
            total += 1

    logging.info("Processed %d listings, matched %d to catalog (%.2f%%)", total, matched, (matched / total * 100) if total else 0)


def ensure_output_dir(path: pathlib.Path) -> None:
    if not path.parent.exists():
        path.parent.mkdir(parents=True, exist_ok=True)


def parse_arguments(argv: Optional[Iterable[str]] = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Normalize MacShop listings")
    parser.add_argument(
        "--clean-input",
        type=pathlib.Path,
        default=pathlib.Path("data/macshop_2500_4017_clean.jsonl"),
        help="Path to cleaned listings JSONL",
    )
    parser.add_argument(
        "--catalog",
        type=pathlib.Path,
        default=pathlib.Path("apple_tw_2015-2025-10-03.json"),
        help="Path to Apple catalog JSON",
    )
    parser.add_argument(
        "--output",
        type=pathlib.Path,
        default=pathlib.Path("data/macshop_2500_4017_normalized.jsonl"),
        help="Path to write normalized JSONL",
    )
    return parser.parse_args(list(argv) if argv is not None else None)


def main(argv: Optional[Iterable[str]] = None) -> int:
    args = parse_arguments(argv)
    logging.basicConfig(level=logging.INFO, format="%(levelname)s: %(message)s")

    if not args.clean_input.exists():
        logging.error("Clean input file %s not found", args.clean_input)
        return 1
    if not args.catalog.exists():
        logging.error("Catalog file %s not found", args.catalog)
        return 1

    catalog_entries = load_catalog(args.catalog)
    logging.info("Loaded %d catalog entries", len(catalog_entries))

    alias_by_category, alias_all = build_alias_structures(catalog_entries)
    logging.info("Prepared %d alias patterns", len(alias_all))

    process_listings(
        args.clean_input,
        args.output,
        catalog_entries,
        alias_by_category,
        alias_all,
    )
    logging.info("Normalized output written to %s", args.output)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
