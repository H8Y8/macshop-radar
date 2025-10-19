#!/usr/bin/env python3
"""
測試顏色正規化功能
"""

from color_normalization import normalize_color, two_stage_color_match, determine_color_family

def test_color_normalization():
    """測試顏色正規化"""
    print("=" * 60)
    print("測試 Python 顏色正規化功能")
    print("=" * 60 + "\n")

    # 測試案例
    test_cases = [
        {
            "name": "iPhone 16 Pro - 沙漠色鈦金屬",
            "raw_color": "沙漠金",
            "text": "[販售] iPhone 16 Pro 256g 沙漠色鈦金屬",
            "catalog_colors": ["黑色鈦金屬", "白色鈦金屬", "原色鈦金屬", "沙漠色鈦金屬"],
            "expected": "沙漠色鈦金屬"
        },
        {
            "name": "iPhone 17 Pro - 藏藍色",
            "raw_color": "藍色",
            "text": "[販售] iPhone 17 Pro 512g 藏藍色",
            "catalog_colors": ["銀色", "宇宙橙色", "藏藍色"],
            "expected": "藏藍色"
        },
        {
            "name": "iPhone 17 Pro - 銀色",
            "raw_color": "銀",
            "text": "[販售] iPhone 17 Pro 256G 銀",
            "catalog_colors": ["銀色", "宇宙橙色", "藏藍色"],
            "expected": "銀色"
        },
        {
            "name": "iPhone 15 Pro - 原色鈦金屬",
            "raw_color": "原鈦",
            "text": "[販售] iPhone 15 Pro 256G 原鈦色",
            "catalog_colors": ["黑色鈦金屬", "白色鈦金屬", "藍色鈦金屬", "原色鈦金屬"],
            "expected": "原色鈦金屬"
        },
        {
            "name": "iPhone 17 - 霧藍色",
            "raw_color": "霧藍",
            "text": "[販售] iPhone 17 256G 霧藍色",
            "catalog_colors": ["黑色", "白色", "霧藍色", "鼠尾草綠色", "薰衣草紫色"],
            "expected": "霧藍色"
        },
        {
            "name": "iPhone Air - 雲白色",
            "raw_color": "白",
            "text": "[販售] iPhone Air 256G 雲白色",
            "catalog_colors": ["太空黑色", "雲白色", "淺金色", "天藍色"],
            "expected": "雲白色"
        }
    ]

    passed = 0
    failed = 0

    for i, test in enumerate(test_cases, 1):
        print(f"\n測試 {i}: {test['name']}")
        print(f"  Raw Color: {test['raw_color']}")
        print(f"  Text: {test['text']}")
        print(f"  Catalog: {test['catalog_colors']}")

        result = normalize_color(
            raw_color=test['raw_color'],
            text=test['text'],
            catalog_colors=test['catalog_colors']
        )

        print(f"  結果:")
        print(f"    Series: {result['series']}")
        print(f"    Family: {result['family']}")
        print(f"    Match Method: {result['match_method']}")
        print(f"    Confidence: {result['confidence']:.2f}")

        if result['series'] == test['expected']:
            print(f"  ✓ 通過")
            passed += 1
        else:
            print(f"  ✗ 失敗 - 預期: {test['expected']}, 實際: {result['series']}")
            failed += 1

    # 測試顏色家族判斷
    print("\n" + "=" * 60)
    print("測試顏色家族判斷")
    print("=" * 60 + "\n")

    family_tests = [
        ("太空黑色", "black"),
        ("銀色", "silver"),
        ("藍色", "blue"),
        ("宇宙橙色", "orange"),
        ("霧藍色", "blue"),
        ("鼠尾草綠色", "green"),
        ("薰衣草紫色", "purple"),
        ("沙漠色鈦金屬", "titanium"),
        ("雲白色", "white"),
    ]

    family_passed = 0
    family_failed = 0

    for color, expected_family in family_tests:
        result_family = determine_color_family(color)
        status = "✓" if result_family == expected_family else "✗"
        print(f"{status} {color:20s} → {result_family:10s} (預期: {expected_family})")

        if result_family == expected_family:
            family_passed += 1
        else:
            family_failed += 1

    # 總結
    print("\n" + "=" * 60)
    print("測試結果總結")
    print("=" * 60)
    print(f"顏色匹配測試: {passed} 通過, {failed} 失敗")
    print(f"顏色家族測試: {family_passed} 通過, {family_failed} 失敗")
    print(f"總計: {passed + family_passed} 通過, {failed + family_failed} 失敗")
    print("=" * 60 + "\n")

    return failed + family_failed == 0


if __name__ == '__main__':
    success = test_color_normalization()
    exit(0 if success else 1)
