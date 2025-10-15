"""Import normalized MacShop listings into Supabase Postgres via REST API."""

from __future__ import annotations

import json
import os
import pathlib
from datetime import datetime
from typing import Iterable, Optional

import requests


NORMALIZED_PATH = pathlib.Path("data/macshop_2500_4017_normalized.jsonl")
CLEAN_PATH = pathlib.Path("data/macshop_2500_4017_clean.jsonl")
ENV_FILES = [pathlib.Path(".env.local"), pathlib.Path(".env")]  # best-effort load

ALLOWED_CATEGORIES = {"iphone", "ipad", "mac", "watch", "airpods"}
LISTINGS_COLUMNS = [
    "post_url",
    "post_intent",
    "category",
    "model",
    "capacity",
    "color_raw",
    "color_series",
    "color_family",
    "price_twd",
    "trade_type",
    "post_time",
    "seller_id",
    "sold_or_acquired",
    "chip",
    "ram_gb",
    "ssd_gb",
    "year",
    "normalized_key",
    "stats_included",
    "overall_confidence",
    "raw_title",
    "raw_content",
]
COLOR_FAMILY_MAP = {
    "黑": "black",
    "黑色": "black",
    "午夜": "black",
    "白": "white",
    "白色": "white",
    "銀": "silver",
    "銀色": "silver",
    "灰": "gray",
    "灰色": "gray",
    "鈦": "gray",
    "金": "gold",
    "金色": "gold",
    "藍": "blue",
    "藍色": "blue",
    "綠": "green",
    "綠色": "green",
    "紫": "purple",
    "紫色": "purple",
    "紅": "red",
    "紅色": "red",
    "粉": "pink",
    "粉色": "pink",
    "粉紅": "pink",
}

SOLD_KEYWORDS = ("售出", "已售", "售完", "賣出", "收到了", "已徵到", "徵到", "成交")
FACE_KEYWORDS = {
    "面交",
    "自取",
    "現場取貨",
    "線下交易",
    "當面",
    "捷運",
    "站前",
    "車站",
    "現場交貨",
}
SHIPPING_KEYWORDS = {
    "郵寄",
    "宅配",
    "賣貨便",
    "店到店",
    "7-11",
    "711",
    "全家",
    "萊爾富",
    "ok超商",
    "順豐",
    "黑貓",
    "郵局",
    "寄送",
    "匯款",
    "貨到付款",
    "物流",
    "超商",
    "蝦皮",
    "露天",
}


def load_env_files() -> None:
    for env_path in ENV_FILES:
        if not env_path.exists():
            continue
        for line in env_path.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            key = key.strip()
            value = value.strip().strip("\"'")
            os.environ.setdefault(key, value)


def load_clean_records(path: pathlib.Path) -> dict[str, dict]:
    cache: dict[str, dict] = {}
    with path.open("r", encoding="utf-8") as handle:
        for line in handle:
            line = line.replace("\x00", "").strip()
            if not line:
                continue
            record = json.loads(line)
            cache[record["post_id"]] = record
    return cache


def determine_post_intent(title: str, hint: Optional[str]) -> str:
    if hint in {"sale", "wanted"}:
        return hint
    if "徵" in title:
        return "wanted"
    return "sale"


def determine_sold_flag(title: str, clean_body: str) -> bool:
    combined = f"{title}\n{clean_body}"
    return any(token in combined for token in SOLD_KEYWORDS)


def detect_trade_type(title: str, clean_body: str) -> Optional[str]:
    combined = f"{title}\n{clean_body}".lower()
    face = any(keyword in combined for keyword in FACE_KEYWORDS)
    shipping = any(keyword in combined for keyword in SHIPPING_KEYWORDS)
    if face and shipping:
        return "both"
    if shipping:
        return "shipping"
    if face:
        return "face_to_face"
    return None


def color_family_from_name(color_name: Optional[str]) -> Optional[str]:
    if not color_name:
        return None
    for key, family in COLOR_FAMILY_MAP.items():
        if key in color_name:
            return family
    return None


def prepare_rows(clean_map: dict[str, dict]) -> list[dict]:
    rows: list[dict] = []
    skipped_stats = {"category": 0, "normalized": 0, "price": 0, "clean": 0, "post_time": 0}
    with NORMALIZED_PATH.open("r", encoding="utf-8") as handle:
        for line in handle:
            line = line.replace("\x00", "").strip()
            if not line:
                continue
            normal = json.loads(line)

            category = normal.get("category")
            if category not in ALLOWED_CATEGORIES:
                skipped_stats["category"] += 1
                continue

            normalized_key = normal.get("normalized_key")
            if not normalized_key:
                skipped_stats["normalized"] += 1
                continue

            price = normal.get("price_twd")
            if price is None:
                skipped_stats["price"] += 1
                continue

            clean_record = clean_map.get(normal["post_id"])
            if not clean_record:
                skipped_stats["clean"] += 1
                continue

            post_time_iso = normal.get("post_time_iso")
            if not post_time_iso:
                skipped_stats["post_time"] += 1
                continue

            intent = determine_post_intent(normal.get("title", ""), clean_record.get("post_intent_hint"))
            sold_flag = determine_sold_flag(normal.get("title", ""), clean_record.get("clean_body", ""))
            color_name = normal.get("color_name")
            trade_type = detect_trade_type(normal.get("title", ""), clean_record.get("clean_body", ""))

            color_family = color_family_from_name(color_name)
            stats_included = bool(price) and normal.get("matched_catalog", False)
            row = {
                "post_url": normal["post_url"],
                "post_intent": intent,
                "category": category,
                "model": normal.get("product_name"),
                "capacity": normal.get("capacity_gb"),
                "color_raw": color_name,
                "color_series": None,
                "color_family": color_family,
                "price_twd": int(price),
                "trade_type": trade_type,
                "post_time": post_time_iso,
                "seller_id": normal.get("author"),
                "sold_or_acquired": sold_flag,
                "chip": None,
                "ram_gb": None,
                "ssd_gb": None,
                "year": None,
                "normalized_key": normalized_key,
                "stats_included": stats_included,
                "overall_confidence": 1.0 if stats_included else 0.5,
                "raw_title": normal.get("title"),
                "raw_content": clean_record.get("clean_body"),
            }

            # Ensure all required keys exist, even if None
            for column in LISTINGS_COLUMNS:
                row.setdefault(column, None)

            rows.append(row)

    total_input = sum(skipped_stats.values()) + len(rows)
    print(
        f"Prepared {len(rows)} rows (skipped {skipped_stats['category']} invalid category,"
        f" {skipped_stats['normalized']} missing normalized key,"
        f" {skipped_stats['price']} missing price,"
        f" {skipped_stats['clean']} missing clean record,"
        f" {skipped_stats['post_time']} missing post time)."
    )
    print(f"Total records considered: {total_input}")
    return rows


def batched(iterable: Iterable[dict], size: int) -> Iterable[list[dict]]:
    batch: list[dict] = []
    for item in iterable:
        batch.append(item)
        if len(batch) >= size:
            yield batch
            batch = []
    if batch:
        yield batch


def import_rows(rows: list[dict], url: str, service_key: str, api_key: Optional[str] = None) -> None:
    endpoint = url.rstrip("/") + "/rest/v1/listings?on_conflict=post_url"
    headers = {
        "apikey": api_key or service_key,
        "Authorization": f"Bearer {service_key}",
        "Content-Type": "application/json",
        "Prefer": "resolution=merge-duplicates",
    }

    success = failed = 0
    for idx, batch in enumerate(batched(rows, 500), start=1):
        response = requests.post(endpoint, headers=headers, json=batch, timeout=30)
        if response.status_code in (200, 201, 204):
            success += len(batch)
            print(f"Batch {idx}: inserted/upserted {len(batch)} rows")
        else:
            failed += len(batch)
            print(
                f"Batch {idx} failed ({response.status_code}): {response.text[:200]}"
            )

    print(f"Import finished. Success: {success}, Failed: {failed}")


def main() -> None:
    load_env_files()
    supabase_url = os.environ.get("NEXT_PUBLIC_SUPABASE_URL") or os.environ.get("SUPABASE_URL")
    service_key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
    if not supabase_url or not service_key:
        raise SystemExit("Supabase credentials not found in environment.")

    clean_map = load_clean_records(CLEAN_PATH)
    rows = prepare_rows(clean_map)
    if not rows:
        print("No rows to import; exiting.")
        return

    import_rows(rows, supabase_url, service_key, os.environ.get("NEXT_PUBLIC_SUPABASE_ANON_KEY"))


if __name__ == "__main__":
    main()
