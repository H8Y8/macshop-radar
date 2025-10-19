#!/usr/bin/env python3
"""
使用本地 AI 修復缺少 color_series 的記錄

功能：
1. 查詢資料庫中 color_series 為 NULL 的記錄
2. 使用本地 AI (http://127.0.0.1:1234) 從 catalog colors 中選擇正確的顏色
3. 更新 color_series 和 color_family 到資料庫

使用方法：
    # Dry run（預設，只顯示不更新）
    python3 scripts/fix_colors_with_local_ai.py --limit 10

    # 實際更新資料庫
    python3 scripts/fix_colors_with_local_ai.py --no-dry-run --limit 0

    # 只處理特定類別
    python3 scripts/fix_colors_with_local_ai.py --category iphone --no-dry-run
"""

import os
import json
import sys
import argparse
import requests
from typing import Dict, List, Optional
from dataclasses import dataclass
from datetime import datetime

from supabase import create_client, Client
from dotenv import load_dotenv

# 載入環境變數
script_dir = os.path.dirname(os.path.abspath(__file__))
project_root = os.path.dirname(script_dir)

env_local_path = os.path.join(project_root, '.env.local')
env_path = os.path.join(project_root, '.env')

if os.path.exists(env_local_path):
    load_dotenv(env_local_path)
    print(f"✓ 已載入 {env_local_path}")
elif os.path.exists(env_path):
    load_dotenv(env_path)
    print(f"✓ 已載入 {env_path}")
else:
    load_dotenv()

# Supabase 配置
SUPABASE_URL = os.getenv("SUPABASE_URL") or os.getenv("NEXT_PUBLIC_SUPABASE_URL")
SUPABASE_SERVICE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY") or os.getenv("SUPABASE_SERVICE_KEY")

# Catalog 路徑
CATALOG_PATH = os.path.join(project_root, "apple_tw_2015-2025-10-03.json")

# 本地 AI API 配置
LOCAL_AI_URL = os.getenv("LOCAL_AI_URL", "http://127.0.0.1:1234")
LOCAL_AI_MODEL = os.getenv("LOCAL_AI_MODEL", "local-model")  # 可以在 .env 中設定


# 顏色家族關鍵字（用於判斷 color_family）
COLOR_FAMILY_KEYWORDS = {
    'titanium': ['鈦金屬', '鈦', 'titan'],
    'black': ['黑', 'midnight', 'obsidian', 'graphite', '太空黑'],
    'white': ['白', '星光', 'starlight', '陶瓷', '銀白', '雲白'],
    'silver': ['銀', 'silver', 'steel'],
    'gray': ['灰', 'graphite', '石墨', 'gray', 'grey'],
    'pink': ['玫瑰金', '玫瑰', '粉', 'pink', 'rose'],
    'gold': ['金', 'gold', '香檳', 'champagne', '淺金'],
    'blue': ['藍', 'blue', 'navy', '海', '天峰', '太平洋', '湛海', '藏藍', '霧藍', '天藍'],
    'green': ['綠', 'green', 'sage', '松嶺青', 'alpine', '鼠尾草'],
    'purple': ['紫', 'purple', 'lavender', '薰衣草', 'violet'],
    'red': ['紅', 'red', 'product'],
    'orange': ['橙', '橘', 'orange', '宇宙橙'],
}


@dataclass
class ColorRecord:
    """顏色記錄"""
    id: str
    category: str
    model: Optional[str]
    color_raw: Optional[str]
    color_series: Optional[str]
    color_family: Optional[str]
    raw_title: str
    raw_content: Optional[str]


class LocalAIColorFixer:
    """使用本地 AI 修復顏色的處理器"""

    def __init__(self):
        """初始化"""
        if not SUPABASE_URL or not SUPABASE_SERVICE_KEY:
            raise ValueError("請設置 SUPABASE_URL 和 SUPABASE_SERVICE_ROLE_KEY 環境變數")

        self.supabase: Client = create_client(SUPABASE_URL, SUPABASE_SERVICE_KEY)
        self.catalog = self._load_catalog()
        self.ai_url = LOCAL_AI_URL

        print(f"✓ 已連接到 Supabase")
        print(f"✓ 已載入 Apple Catalog ({len(self.catalog)} 個產品類別)")
        print(f"✓ 本地 AI URL: {self.ai_url}")

    def _load_catalog(self) -> Dict[str, List[Dict]]:
        """載入 Apple Catalog"""
        try:
            with open(CATALOG_PATH, 'r', encoding='utf-8') as f:
                data = json.load(f)
                return {k: v for k, v in data.items() if k != 'meta'}
        except FileNotFoundError:
            raise FileNotFoundError(f"找不到 Apple Catalog 文件: {CATALOG_PATH}")

    def _get_category_catalog(self, category: str) -> List[Dict]:
        """獲取特定類別的 Catalog"""
        category_map = {
            'iphone': 'iPhone',
            'ipad': 'iPad',
            'mac': 'MacBook',
            'watch': 'AppleWatch',
            'airpods': 'AirPods'
        }

        catalog_key = category_map.get(category)
        if not catalog_key or catalog_key not in self.catalog:
            return []

        return self.catalog[catalog_key]

    def _get_catalog_colors(self, category: str, model: str) -> Optional[List[str]]:
        """獲取產品的 catalog 顏色列表"""
        category_catalog = self._get_category_catalog(category)

        for product in category_catalog:
            if product.get('product') == model:
                return product.get('colors', [])

        return None

    def _determine_color_family(self, color_series: Optional[str]) -> Optional[str]:
        """根據 color_series 判斷 color_family"""
        if not color_series:
            return None

        color_lower = color_series.lower()

        for family, keywords in COLOR_FAMILY_KEYWORDS.items():
            for keyword in keywords:
                if keyword.lower() in color_lower:
                    return family

        return 'other'

    def _call_local_ai(self, title: str, content: str, catalog_colors: List[str]) -> Optional[str]:
        """
        調用本地 AI 選擇正確的顏色

        Args:
            title: 文章標題
            content: 文章內容
            catalog_colors: 該產品可用的顏色列表

        Returns:
            AI 選擇的顏色名稱，或 None
        """
        prompt = f"""你是一個專業的 Apple 產品顏色識別助手。請從以下 catalog 顏色列表中選擇最合適的顏色。

## Catalog 可用顏色：
{json.dumps(catalog_colors, ensure_ascii=False)}

## 文章標題：
{title}

## 文章內容：
{content[:500]}  # 限制內容長度避免太長

## 指示：
請從上面的 catalog 顏色列表中選擇一個最匹配的顏色。
如果標題或內容中提到 "橘"、"橘色"、"宇宙橘"，應該匹配到 "宇宙橙色"。
如果提到 "藍"、"藍色"、"藏藍"，應該匹配到 "藏藍色"。
如果提到 "銀"，應該匹配到 "銀色"。

**重要**：你必須從 catalog 列表中選擇，不要自創顏色名稱。

請直接回答顏色名稱，不要有其他文字。如果無法確定，請回答 "unknown"。
"""

        try:
            # 調用本地 AI API (OpenAI 兼容格式)
            response = requests.post(
                f"{self.ai_url}/v1/chat/completions",
                headers={"Content-Type": "application/json"},
                json={
                    "model": LOCAL_AI_MODEL,
                    "messages": [
                        {
                            "role": "system",
                            "content": "你是專業的 Apple 產品顏色識別助手，專門從 catalog 列表中選擇正確的顏色名稱。"
                        },
                        {
                            "role": "user",
                            "content": prompt
                        }
                    ],
                    "temperature": 0.1,
                    "max_tokens": 50
                },
                timeout=30
            )

            if response.status_code != 200:
                print(f"  ⚠ AI API 錯誤: {response.status_code} - {response.text}")
                return None

            data = response.json()
            ai_color = data.get('choices', [{}])[0].get('message', {}).get('content', '').strip()

            # 清理 AI 回應
            ai_color = ai_color.strip('"').strip("'").strip()

            # 檢查 AI 是否回答 "unknown" 或空字串
            if not ai_color or ai_color.lower() == 'unknown':
                return None

            # 驗證 AI 選擇的顏色是否在 catalog 中
            if ai_color in catalog_colors:
                return ai_color
            else:
                print(f"  ⚠ AI 選擇的顏色 '{ai_color}' 不在 catalog 中")
                return None

        except requests.exceptions.Timeout:
            print(f"  ⚠ AI API 請求超時")
            return None
        except requests.exceptions.ConnectionError:
            print(f"  ⚠ 無法連接到本地 AI ({self.ai_url})")
            print(f"  提示: 請確保本地 AI 服務正在運行")
            return None
        except Exception as e:
            print(f"  ⚠ AI API 錯誤: {e}")
            return None

    def query_records(
        self,
        category: Optional[str] = None,
        limit: int = 0
    ) -> List[ColorRecord]:
        """查詢需要處理的記錄（color_series 為 NULL）

        Args:
            category: 產品類別（None 表示所有類別）
            limit: 最大記錄數（0 表示無限制）
        """
        print(f"\n正在查詢記錄...")
        print(f"  類別篩選: {category or '全部'}")
        print(f"  數量限制: {limit if limit > 0 else '無限制'}")

        results = []
        page_size = 1000
        offset = 0

        while True:
            try:
                # 構建查詢
                query = self.supabase.table('listings').select(
                    'id, category, model, color_raw, color_series, color_family, raw_title, raw_content'
                )

                # 只查詢 color_series 為 NULL 且有 model 的記錄
                query = query.is_('color_series', 'null')
                query = query.not_.is_('model', 'null')

                # 類別篩選
                if category:
                    query = query.eq('category', category)

                # 排序和分頁
                query = query.order('post_time', desc=True)
                query = query.range(offset, offset + page_size - 1)

                response = query.execute()

                if not response.data:
                    break

                # 添加到結果
                for record in response.data:
                    results.append(ColorRecord(
                        id=record['id'],
                        category=record['category'],
                        model=record.get('model'),
                        color_raw=record.get('color_raw'),
                        color_series=record.get('color_series'),
                        color_family=record.get('color_family'),
                        raw_title=record['raw_title'],
                        raw_content=record.get('raw_content')
                    ))

                # 檢查是否達到 limit
                if limit > 0 and len(results) >= limit:
                    return results[:limit]

                # 檢查是否是最後一頁
                if len(response.data) < page_size:
                    break

                offset += page_size
                print(f"  已查詢 {len(results)} 筆記錄...")

            except Exception as e:
                print(f"⚠ 查詢錯誤 (offset={offset}): {e}")
                break

        print(f"✓ 共查詢到 {len(results)} 筆 color_series 為 NULL 的記錄")
        return results[:limit] if limit > 0 else results

    def fix_record_color(self, record: ColorRecord) -> Optional[Dict]:
        """使用本地 AI 修復單筆記錄的顏色

        Returns:
            更新資料字典，如果不需要更新則返回 None
        """
        # 獲取 catalog 顏色列表
        catalog_colors = self._get_catalog_colors(record.category, record.model)

        if not catalog_colors:
            print(f"  ⚠ 找不到 {record.model} 的 catalog 顏色列表")
            return None

        # 調用本地 AI
        print(f"  → 調用本地 AI 分析...")
        ai_color = self._call_local_ai(
            record.raw_title,
            record.raw_content or '',
            catalog_colors
        )

        if not ai_color:
            return None

        # 判斷 color_family
        color_family = self._determine_color_family(ai_color)

        return {
            'color_series': ai_color,
            'color_family': color_family
        }

    def update_record(self, record_id: str, updates: Dict) -> bool:
        """更新單筆記錄"""
        try:
            response = self.supabase.table('listings').update(updates).eq('id', record_id).execute()
            return True
        except Exception as e:
            print(f"  ⚠ 更新記錄錯誤 ({record_id}): {e}")
            return False

    def process_batch(
        self,
        category: Optional[str] = None,
        limit: int = 0,
        dry_run: bool = True
    ):
        """批次處理記錄

        Args:
            category: 產品類別（None 表示所有類別）
            limit: 最大處理數量（0 表示無限制）
            dry_run: 是否為 dry run 模式（只顯示不更新）
        """
        print(f"\n{'=' * 60}")
        print(f"使用本地 AI 修復缺少 color_series 的記錄")
        print(f"  類別: {category or '全部'}")
        print(f"  限制: {limit if limit > 0 else '無限制'}")
        print(f"  模式: {'Dry Run (不更新)' if dry_run else '實際更新'}")
        print(f"{'=' * 60}\n")

        # 查詢記錄
        records = self.query_records(category=category, limit=limit)

        if not records:
            print("✓ 沒有找到需要處理的記錄")
            return

        # 統計
        total = len(records)
        fixed = 0
        failed = 0
        skipped = 0

        # 處理每筆記錄
        for i, record in enumerate(records, 1):
            print(f"\n[{i}/{total}] 處理記錄: {record.id}")
            print(f"  型號: {record.model}")
            print(f"  原始顏色: {record.color_raw}")
            print(f"  標題: {record.raw_title[:60]}...")

            # 使用 AI 修復顏色
            updates = self.fix_record_color(record)

            if updates is None:
                # 無法修復
                print(f"  ✗ 無法確定顏色")
                failed += 1
                continue

            # 顯示更新資訊
            print(f"  ✓ AI 選擇: {updates['color_series']} ({updates['color_family']})")

            if not dry_run:
                # 實際更新
                if self.update_record(record.id, updates):
                    print(f"  ✅ 已更新到資料庫")
                    fixed += 1
                else:
                    print(f"  ❌ 更新失敗")
                    failed += 1
            else:
                print(f"  → (dry run 模式，不實際更新)")
                fixed += 1

        # 顯示摘要
        print(f"\n{'=' * 60}")
        print(f"處理完成摘要:")
        print(f"  總計: {total} 筆")
        print(f"  成功: {fixed} 筆")
        print(f"  失敗: {failed} 筆")
        if dry_run:
            print(f"\n  (這是 dry run 模式，沒有實際更新資料庫)")
        print(f"{'=' * 60}\n")


def main():
    """主函數"""
    parser = argparse.ArgumentParser(
        description='使用本地 AI 修復缺少 color_series 的記錄',
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
範例:
  # Dry run 模式（預設）- 處理前 10 筆
  python3 scripts/fix_colors_with_local_ai.py --limit 10

  # 實際更新所有記錄
  python3 scripts/fix_colors_with_local_ai.py --no-dry-run --limit 0

  # 只處理 iPhone
  python3 scripts/fix_colors_with_local_ai.py --category iphone --no-dry-run

  # 處理前 50 筆 iPad
  python3 scripts/fix_colors_with_local_ai.py --category ipad --limit 50 --no-dry-run

環境變數:
  LOCAL_AI_URL      - 本地 AI API 地址（預設: http://127.0.0.1:1234）
  LOCAL_AI_MODEL    - 本地 AI 模型名稱（預設: local-model）
        """
    )

    parser.add_argument(
        '--dry-run',
        action='store_true',
        default=True,
        help='只顯示結果，不實際更新資料庫（預設）'
    )

    parser.add_argument(
        '--no-dry-run',
        dest='dry_run',
        action='store_false',
        help='實際更新資料庫'
    )

    parser.add_argument(
        '--limit',
        type=int,
        default=10,
        help='處理的最大記錄數（預設: 10，設為 0 表示無限制）'
    )

    parser.add_argument(
        '--category',
        type=str,
        choices=['iphone', 'ipad', 'mac', 'watch', 'airpods'],
        help='只處理特定類別的記錄'
    )

    args = parser.parse_args()

    try:
        fixer = LocalAIColorFixer()
        fixer.process_batch(
            category=args.category,
            limit=args.limit,
            dry_run=args.dry_run
        )
    except KeyboardInterrupt:
        print("\n\n已中斷")
        sys.exit(0)
    except Exception as e:
        print(f"\n錯誤: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)


if __name__ == '__main__':
    main()
