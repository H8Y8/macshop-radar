#!/bin/bash
# 測試批次顏色正規化功能

echo "==========================================="
echo "測試批次顏色正規化功能"
echo "==========================================="
echo ""

# 確保在正確的目錄
cd "$(dirname "$0")/.." || exit 1

echo "1. Dry run 模式：處理前 10 筆記錄"
echo "-------------------------------------------"
python3 scripts/batch_normalize_colors.py --limit 10
echo ""

echo ""
echo "2. Dry run 模式：只處理 iPhone，前 20 筆"
echo "-------------------------------------------"
python3 scripts/batch_normalize_colors.py --category iphone --limit 20
echo ""

echo ""
echo "測試完成！"
echo ""
echo "如果要實際更新資料庫，請執行："
echo "  python3 scripts/batch_normalize_colors.py --no-dry-run --limit 0"
echo ""
echo "注意："
echo "  - 這會更新所有有 model 的記錄"
echo "  - 只會更新非標準顏色的記錄"
echo "  - 已經是標準顏色的記錄會自動跳過"
echo ""
