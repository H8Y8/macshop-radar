"""
顏色正規化模組
實現兩階段顏色匹配策略：
1. 第一階段：快速 catalog 直接匹配
2. 第二階段：模糊匹配（僅在第一階段失敗時）
"""

import re
from typing import Optional, Dict, List, Tuple

# 顏色家族關鍵字映射（順序很重要：更具體的關鍵字應該先檢查）
COLOR_KEYWORDS = [
    ("titanium", ["鈦金屬", "鈦", "titan"]),  # 必須先檢查，避免被 "金" 誤判
    ("black", ["黑", "midnight", "obsidian", "graphite", "太空黑"]),
    ("white", ["白", "星光", "starlight", "陶瓷", "銀白", "雲白"]),
    ("silver", ["銀", "silver", "steel"]),
    ("gray", ["灰", "graphite", "石墨", "gray", "grey"]),
    ("pink", ["玫瑰金", "玫瑰", "粉", "pink", "rose"]),
    ("gold", ["金", "gold", "香檳", "champagne", "淺金"]),
    ("blue", ["藍", "blue", "navy", "海", "天峰", "太平洋", "湛海", "藏藍", "霧藍", "天藍"]),
    ("green", ["綠", "green", "sage", "松嶺青", "alpine", "鼠尾草"]),
    ("purple", ["紫", "purple", "lavender", "薰衣草", "violet"]),
    ("red", ["紅", "red", "product"]),
    ("orange", ["橙", "橘", "orange", "宇宙橙"])
]

# 顏色同義詞表（與 TypeScript 版本一致）
COLOR_SYNONYMS = {
    # 黑色系
    "太空灰色": ["spacegray", "spacegrey", "太空灰"],
    "太空灰": ["spacegray", "spacegrey"],
    "太空黑色": ["spaceblack", "太空黑"],
    "太空黑": ["spaceblack"],
    "午夜色": ["midnight", "午夜", "午夜黑"],
    "午夜黑": ["midnight"],
    "黑色": ["black"],
    "曜石黑色": ["obsidian", "曜石黑"],

    # 白色系
    "星光色": ["starlight", "星光"],
    "陶瓷白色": ["ceramicwhite", "陶瓷白", "白色"],
    "白色": ["white"],
    "雲白色": ["cloudwhite", "雲白"],

    # 灰色系
    "石墨色": ["graphite", "石墨"],

    # 金色系
    "玫瑰金色": ["rosegold", "玫瑰金", "玫瑰"],
    "金色": ["gold"],
    "香檳金": ["champagne", "champagnegold"],
    "淺金色": ["lightgold", "淺金"],

    # 粉色系
    "粉紅色": ["pink", "粉紅", "粉"],
    "粉色": ["pink"],

    # 藍色系
    "天峰藍色": ["sierrablue", "天峰藍", "天峰"],
    "天藍色": ["skyblue", "天藍"],
    "太平洋藍色": ["pacificblue", "太平洋藍"],
    "藍色": ["blue"],
    "海軍藍": ["navy", "navyblue"],
    "霧藍色": ["mistblue", "霧藍"],
    "湛海藍色": ["湛海藍", "湛海"],
    "藏藍色": ["deepnavy", "藏藍", "navyblue"],

    # 綠色系
    "綠色": ["green"],
    "鼠尾草綠色": ["sagegreen", "鼠尾草綠", "鼠尾草"],
    "松嶺青色": ["alpinegreen", "松嶺青"],
    "湖水綠色": ["湖水綠"],

    # 紫色系
    "深紫色": ["deeppurple", "深紫"],
    "紫色": ["purple"],
    "薰衣草色": ["lavender", "薰衣草"],
    "薰衣草紫色": ["lavenderpurple", "薰衣草紫", "薰衣草"],

    # 紅色系
    "紅色": ["red", "product"],

    # 黃色系
    "黃色": ["yellow"],

    # 橙色系
    "橙色": ["orange"],
    "宇宙橙色": ["cosmicorange", "宇宙橙"],

    # 銀色系
    "銀色": ["silver"],

    # 鈦金屬色系
    "鈦金屬色": ["titanium", "鈦"],
    "原色鈦金屬": ["naturaltitanium", "原色鈦", "原鈦"],
    "白色鈦金屬": ["whitetitanium", "白鈦"],
    "黑色鈦金屬": ["blacktitanium", "黑鈦"],
    "藍色鈦金屬": ["bluetitanium", "藍鈦"],
    "沙漠色鈦金屬": ["deserttitanium", "沙漠鈦", "沙漠金", "沙漠色"]
}


def normalize_color_string(text: str) -> str:
    """
    正規化顏色字串
    - 轉小寫
    - 移除空白和特殊字元
    - 移除 "色" 字
    """
    if not text:
        return ""

    # 轉小寫
    normalized = text.lower()
    # 移除空白
    normalized = re.sub(r'\s+', '', normalized)
    # 移除結尾的 "色"
    normalized = re.sub(r'色$', '', normalized)
    # 只保留中文、英文、數字
    normalized = re.sub(r'[^\u4e00-\u9fa5a-z0-9]', '', normalized)

    return normalized


def build_color_variants(color: str) -> set:
    """
    建立顏色的所有變體
    """
    variants = set()

    # 加入原始顏色
    trimmed = color.strip()
    normalized = normalize_color_string(trimmed)
    if normalized:
        variants.add(normalized)

    # 移除 "色" 字的變體
    if trimmed.endswith("色"):
        variants.add(normalize_color_string(trimmed[:-1]))

    # 加入同義詞
    if trimmed in COLOR_SYNONYMS:
        for synonym in COLOR_SYNONYMS[trimmed]:
            variants.add(normalize_color_string(synonym))

    # 移除空字串
    variants.discard("")

    return variants


def build_color_lookup(colors: List[str]) -> Dict[str, str]:
    """
    為產品的顏色列表建立查找表

    Args:
        colors: 產品的顏色列表（來自 catalog）

    Returns:
        變體 -> 標準顏色名稱的映射
    """
    lookup = {}

    for color in colors:
        variants = build_color_variants(color)
        for variant in variants:
            lookup[variant] = color

    return lookup


def fast_catalog_color_match(
    raw_color: Optional[str],
    text: str,
    color_lookup: Dict[str, str]
) -> Optional[str]:
    """
    第一階段：快速 catalog 直接匹配
    使用正規化和大小寫不敏感的字串比對

    Args:
        raw_color: 原始顏色字串
        text: 完整文字（標題+內容）
        color_lookup: 顏色查找表（變體 -> 標準名稱）

    Returns:
        匹配到的標準顏色名稱，或 None
    """
    # 優先使用 raw_color
    if raw_color:
        normalized = normalize_color_string(raw_color)

        # 完全匹配
        if normalized in color_lookup:
            return color_lookup[normalized]

        # 包含匹配
        for variant, label in color_lookup.items():
            if variant and variant in normalized:
                return label

    # 從完整文字中尋找
    text_normalized = normalize_color_string(text)

    # 完全匹配
    for variant, label in color_lookup.items():
        if variant == text_normalized:
            return label

    # 包含匹配
    for variant, label in color_lookup.items():
        if variant and variant in text_normalized:
            return label

    return None


def fuzzy_color_match(
    raw_color: Optional[str],
    text: str,
    catalog_colors: List[str]
) -> Optional[Tuple[str, float]]:
    """
    第二階段：模糊匹配
    當 catalog 直接匹配失敗時使用

    Returns:
        (匹配的顏色, 信心度) 或 None
    """
    text_lower = text.lower()
    best_match = None

    for color in catalog_colors:
        variants = build_color_variants(color)
        for variant in variants:
            if variant.lower() in text_lower:
                confidence = 0.7  # 模糊匹配信心度較低
                if not best_match or confidence > best_match[1]:
                    best_match = (color, confidence)

    return best_match


def two_stage_color_match(
    raw_color: Optional[str],
    text: str,
    catalog_colors: Optional[List[str]]
) -> Dict:
    """
    兩階段顏色匹配策略

    Args:
        raw_color: 原始顏色字串
        text: 完整文字（標題+內容）
        catalog_colors: 產品的 catalog 顏色列表

    Returns:
        {
            'series': 匹配到的顏色系列名稱,
            'match_method': 'catalog' | 'fuzzy' | 'none',
            'confidence': 0-1
        }
    """
    if not catalog_colors:
        return {
            'series': None,
            'match_method': 'none',
            'confidence': 0
        }

    # 建立顏色查找表
    color_lookup = build_color_lookup(catalog_colors)

    # 第一階段：快速 catalog 直接匹配
    catalog_match = fast_catalog_color_match(raw_color, text, color_lookup)
    if catalog_match:
        return {
            'series': catalog_match,
            'match_method': 'catalog',
            'confidence': 1.0
        }

    # 第二階段：模糊匹配
    fuzzy_match = fuzzy_color_match(raw_color, text, catalog_colors)
    if fuzzy_match:
        color, confidence = fuzzy_match
        return {
            'series': color,
            'match_method': 'fuzzy',
            'confidence': confidence
        }

    return {
        'series': None,
        'match_method': 'none',
        'confidence': 0
    }


def determine_color_family(source: Optional[str]) -> Optional[str]:
    """
    根據顏色名稱判斷顏色家族

    Args:
        source: 顏色名稱（color_series 或 color_raw）

    Returns:
        顏色家族名稱或 None
    """
    if not source:
        return None

    lower = source.lower()

    # 按順序檢查（更具體的關鍵字先檢查）
    for family, keywords in COLOR_KEYWORDS:
        for keyword in keywords:
            if keyword.lower() in lower:
                return family

    return "other"


def normalize_color(
    raw_color: Optional[str],
    text: str,
    catalog_colors: Optional[List[str]]
) -> Dict:
    """
    完整的顏色正規化流程

    Args:
        raw_color: 原始顏色字串
        text: 完整文字（標題+內容）
        catalog_colors: 產品的 catalog 顏色列表

    Returns:
        {
            'raw': 原始顏色,
            'series': 正規化的顏色系列名稱,
            'family': 顏色家族
        }
    """
    # 兩階段顏色匹配
    match_result = two_stage_color_match(raw_color, text, catalog_colors)

    # 判斷顏色家族
    family = determine_color_family(match_result['series'])

    # 如果沒有匹配到 series，嘗試從 raw_color 判斷 family
    if not family and raw_color:
        family = determine_color_family(raw_color)

    return {
        'raw': raw_color,
        'series': match_result['series'],
        'family': family,
        'match_method': match_result['match_method'],
        'confidence': match_result['confidence']
    }
