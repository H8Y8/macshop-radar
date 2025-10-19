#!/bin/bash
# 測試低信心度記錄重新分析功能

echo "==================================="
echo "測試低信心度記錄重新分析功能"
echo "==================================="
echo ""

# 確保在正確的目錄
cd "$(dirname "$0")/.." || exit 1

echo "1. Dry run 模式：檢查信心度低於 1.0 的前 5 筆記錄"
echo "-----------------------------------"
python3 scripts/complete_incomplete_data.py --low-confidence 1.0 --limit 5
echo ""

echo ""
echo "2. Dry run 模式：檢查信心度低於 0.9 的前 10 筆記錄"
echo "-----------------------------------"
python3 scripts/complete_incomplete_data.py --low-confidence 0.9 --limit 10
echo ""

echo ""
echo "測試完成！"
echo ""
echo "如果要實際更新資料庫，請執行："
echo "python3 scripts/complete_incomplete_data.py --low-confidence 1.0 --no-dry-run --limit 0"
echo ""
echo "注意：這會重新分析所有信心度低於 1.0 的記錄，包括："
echo "  - 重新驗證 model、capacity、color 等所有欄位"
echo "  - 使用最新的 Apple Catalog 進行匹配"
echo "  - 執行完整的顏色正規化流程"
echo "  - 更新 overall_confidence 為新的信心度"
echo "  - 重新計算 normalized_key"
