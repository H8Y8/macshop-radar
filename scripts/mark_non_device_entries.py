"""Mark accessory or multi-item listings as unmatched in the normalized dataset."""

from __future__ import annotations

import json
import pathlib
import re
from typing import Iterable, Optional

ACCESSORY_KEYWORDS = {
    "保護殼",
    "矽膠殼",
    "手機殼",
    "殼",
    "保護套",
    "皮套",
    "背蓋",
    "保護貼",
    "玻璃貼",
    "貼膜",
    "膜",
    "錶帶",
    "錶扣",
    "束帶",
    "表帶",
    "護盾",
    "豆腐頭",
    "充電器",
    "充電線",
    "充電座",
    "電源線",
    "電源供應器",
    "MagSafe",
    "magsafe",
    "轉接頭",
    "轉接器",
    "線材",
    "保護框",
    "保護環",
    "按鍵套",
    "鍵盤",
    "滑鼠",
    "手寫筆",
    "apple pencil",
    "pencil",
    "支架",
    "立架",
    "底座",
    "掛繩",
    "吊繩",
    "吊飾",
    "貼紙",
    "保護玻璃",
    "防塵",
}

SEPARATORS = ["/", "、", "與", "跟", "及", "+", "和"]

DEVICE_PATTERNS = {
    "iphone": re.compile(r"iphone\s*(?:\d|se|mini|max|pro)", re.IGNORECASE),
    "ipad": re.compile(r"ipad\s*(?:\d|mini|air|pro)?", re.IGNORECASE),
    "macbook": re.compile(r"mac\s*book", re.IGNORECASE),
    "imac": re.compile(r"imac", re.IGNORECASE),
    "macmini": re.compile(r"mac\s*mini", re.IGNORECASE),
    "macstudio": re.compile(r"mac\s*studio", re.IGNORECASE),
    "macpro": re.compile(r"mac\s*pro", re.IGNORECASE),
    "applewatch": re.compile(r"apple\s*watch|watch\s*s\d|watch\s*ultra", re.IGNORECASE),
    "airpods": re.compile(r"airpods?", re.IGNORECASE),
    "homepod": re.compile(r"homepod", re.IGNORECASE),
    "appletv": re.compile(r"apple\s*tv", re.IGNORECASE),
}

QUANTITY_KEYWORDS = {"雙機", "兩台", "兩支", "三台", "多台", "多支", "雙機"}


def is_accessory(title: str) -> bool:
    title_lower = title.lower()
    for keyword in ACCESSORY_KEYWORDS:
        if keyword.lower() in title_lower:
            return True
    return False


def is_multi_item(title: str) -> bool:
    title_lower = title.lower()
    if any(q in title for q in QUANTITY_KEYWORDS):
        return True

    category_hits = {}
    total_hits = 0
    for key, pattern in DEVICE_PATTERNS.items():
        matches = pattern.findall(title_lower)
        if matches:
            category_hits[key] = len(matches)
            total_hits += len(matches)

    if len([k for k, v in category_hits.items() if v > 0]) >= 2:
        return True

    if total_hits >= 2:
        if any(sep in title for sep in SEPARATORS):
            return True
        if category_hits.get("iphone", 0) >= 2:
            return True
        if category_hits.get("ipad", 0) >= 2:
            return True

    return False


def mark_records(
    input_path: pathlib.Path,
    output_path: Optional[pathlib.Path] = None,
) -> int:
    output_path = output_path or input_path
    updates = 0
    temp_lines = []
    with input_path.open("r", encoding="utf-8") as handle:
        for line in handle:
            sanitized = line.replace("\x00", "").strip()
            if not sanitized:
                temp_lines.append("\n")
                continue
            record = json.loads(sanitized)
            title = record.get("title", "")
            if not title:
                temp_lines.append(line)
                continue

            accessory = is_accessory(title)
            multi = is_multi_item(title)

            if accessory or multi:
                if record.get("matched_catalog"):
                    record["matched_catalog"] = False
                    record["product_name"] = None
                    record["model_number"] = None
                    record["normalized_key"] = None
                    updates += 1
                else:
                    # Already unmatched but ensure fields cleared
                    record["product_name"] = None
                    record["model_number"] = None
                    record["normalized_key"] = None
            temp_lines.append(json.dumps(record, ensure_ascii=False) + "\n")

    output_path.write_text("".join(temp_lines), encoding="utf-8")
    return updates


def main(argv: Optional[Iterable[str]] = None) -> None:
    dataset_path = pathlib.Path("data/macshop_2500_4017_normalized.jsonl")
    updates = mark_records(dataset_path)
    print(f"Updated {updates} records to matched_catalog=false")


if __name__ == "__main__":
    main()
