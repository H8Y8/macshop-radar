#!/bin/bash
# 快速運行腳本的 Shell 包裝器

cd "$(dirname "$0")"

# 啟動虛擬環境
source venv/bin/activate

# 運行 Python 腳本
python complete_incomplete_data.py "$@"

# 退出虛擬環境
deactivate
