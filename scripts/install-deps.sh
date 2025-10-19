#!/bin/bash
# 在虛擬環境中安裝 Python 依賴

echo "正在安裝 Python 依賴..."
echo ""

# 檢查是否在虛擬環境中
if [[ -z "$VIRTUAL_ENV" ]]; then
    echo "⚠️  警告：未檢測到虛擬環境"
    echo "請先激活虛擬環境："
    echo "  source venv/bin/activate"
    echo ""
    exit 1
fi

echo "✓ 檢測到虛擬環境：$VIRTUAL_ENV"
echo ""

# 安裝依賴
python -m pip install -r scripts/requirements.txt

if [ $? -eq 0 ]; then
    echo ""
    echo "✅ 依賴安裝成功！"
    echo ""
    echo "現在可以運行腳本了："
    echo "  python3 scripts/complete_incomplete_data.py --low-confidence 1.0 --limit 5"
else
    echo ""
    echo "❌ 依賴安裝失敗"
    exit 1
fi
