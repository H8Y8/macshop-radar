#!/usr/bin/env python3
"""
批次顏色正規化腳本

功能：
1. 查詢資料庫中所有有 model 的記錄
2. 檢查 color_series 是否已經是該型號的標準顏色
3. 只對非標準顏色執行正規化（跳過已經正確的記錄）
4. 批次更新資料庫

使用方法：
    # Dry run（預設，只顯示不更新）
    python3 scripts/batch_normalize_colors.py --limit 100

    # 實際更新資料庫
    python3 scripts/batch_normalize_colors.py --no-dry-run --limit 0

    # 只處理特定類別
    python3 scripts/batch_normalize_colors.py --category iphone --no-dry-run
"""

import os
import json
import sys
import argparse
from typing import Dict, List, Optional
from dataclasses import dataclass
from datetime import datetime, timezone

from supabase import create_client, Client
from dotenv import load_dotenv
from color_normalization import normalize_color, build_color_lookup

# 載入環境變數
script_dir = os.path.dirname(os.path.abspath(__file__))
project_root = os.path.dirname(script_dir)

env_local_path = os.path.join(project_root, '.env.local')
env_path = os.path.join(project_root, '.env')

if os.path.exists(env_local_path):
    load_dotenv(env_local_path)
elif os.path.exists(env_path):
    load_dotenv(env_path)
else:
    load_dotenv()

# Supabase 配置
SUPABASE_URL = os.getenv("SUPABASE_URL") or os.getenv("NEXT_PUBLIC_SUPABASE_URL")
SUPABASE_SERVICE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY") or os.getenv("SUPABASE_SERVICE_KEY")

# Catalog 路徑
CATALOG_PATH = os.path.join(project_root, "apple_tw_2015-2025-10-03.json")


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


class BatchColorNormalizer:
    """批次顏色正規化器"""

    def __init__(self):
        """初始化"""
        if not SUPABASE_URL or not SUPABASE_SERVICE_KEY:
            raise ValueError("請設置 SUPABASE_URL 和 SUPABASE_SERVICE_ROLE_KEY 環境變數")

        self.supabase: Client = create_client(SUPABASE_URL, SUPABASE_SERVICE_KEY)
        self.catalog = self._load_catalog()

        print(f"✓ 已連接到 Supabase")
        print(f"✓ 已載入 Apple Catalog ({len(self.catalog)} 個產品類別)")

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

    def _is_color_in_catalog(self, color_series: Optional[str], catalog_colors: Optional[List[str]]) -> bool:
        """檢查顏色是否已經在 catalog 中（標準顏色）"""
        if not color_series or not catalog_colors:
            return False

        # 直接比對
        if color_series in catalog_colors:
            return True

        # 使用顏色查找表比對（考慮同義詞）
        color_lookup = build_color_lookup(catalog_colors)

        # 正規化後檢查
        from color_normalization import normalize_color_string
        normalized = normalize_color_string(color_series)

        if normalized in color_lookup:
            return True

        return False

    def query_records(
        self,
        category: Optional[str] = None,
        limit: int = 0
    ) -> List[ColorRecord]:
        """查詢需要處理的記錄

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

                # 只查詢有 model 的記錄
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

        print(f"✓ 共查詢到 {len(results)} 筆記錄")
        return results[:limit] if limit > 0 else results

    def normalize_record(self, record: ColorRecord) -> Optional[Dict]:
        """對單筆記錄執行顏色正規化

        Returns:
            更新資料字典，如果不需要更新則返回 None
        """
        # 獲取 catalog 顏色列表
        catalog_colors = self._get_catalog_colors(record.category, record.model)

        if not catalog_colors:
            # 沒有 catalog 顏色資料，跳過
            return None

        # 檢查 color_series 是否已經是標準顏色
        if self._is_color_in_catalog(record.color_series, catalog_colors):
            # 已經是標準顏色，跳過
            return None

        # 需要正規化
        text = f"{record.raw_title} {record.raw_content or ''}"
        color_result = normalize_color(
            raw_color=record.color_raw,
            text=text,
            catalog_colors=catalog_colors
        )

        # 如果正規化後的顏色與原來相同，跳過
        if (color_result['series'] == record.color_series and
            color_result['family'] == record.color_family):
            return None

        # 構建更新資料
        updates = {}

        # 只在正規化結果不是 None 時才更新
        # 避免把有效的 color_series 改成 None
        if color_result['series'] is not None and color_result['series'] != record.color_series:
            updates['color_series'] = color_result['series']

        if color_result['family'] is not None and color_result['family'] != record.color_family:
            updates['color_family'] = color_result['family']

        return updates if updates else None

    def update_record(self, record_id: str, updates: Dict) -> bool:
        """更新單筆記錄"""
        try:
            response = self.supabase.table('listings').update(updates).eq('id', record_id).execute()
            return True
        except Exception as e:
            print(f"⚠ 更新記錄錯誤 ({record_id}): {e}")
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
        print(f"開始批次顏色正規化")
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
        skipped = 0
        updated = 0
        failed = 0

        # 處理每筆記錄
        for i, record in enumerate(records, 1):
            # 檢查是否需要更新
            updates = self.normalize_record(record)

            if updates is None:
                # 跳過（已經是標準顏色或無法正規化）
                skipped += 1

                if i <= 10 or i % 100 == 0:  # 只顯示前 10 筆和每 100 筆
                    print(f"[{i}/{total}] ⏭️  跳過: {record.model} - color_series已是標準顏色")

                continue

            # 顯示更新資訊
            print(f"\n[{i}/{total}] 🔄 處理記錄: {record.id}")
            print(f"  型號: {record.model}")
            print(f"  原始顏色: {record.color_raw}")
            print(f"  舊 color_series: {record.color_series}")
            print(f"  新 color_series: {updates.get('color_series', record.color_series)}")
            print(f"  舊 color_family: {record.color_family}")
            print(f"  新 color_family: {updates.get('color_family', record.color_family)}")

            if not dry_run:
                # 實際更新
                if self.update_record(record.id, updates):
                    print(f"  ✅ 已更新")
                    updated += 1
                else:
                    print(f"  ❌ 更新失敗")
                    failed += 1
            else:
                print(f"  → (dry run 模式，不實際更新)")
                updated += 1

        # 顯示摘要
        print(f"\n{'=' * 60}")
        print(f"處理完成摘要:")
        print(f"  總計: {total} 筆")
        print(f"  跳過: {skipped} 筆 (已是標準顏色)")
        print(f"  更新: {updated} 筆")
        print(f"  失敗: {failed} 筆")
        if dry_run:
            print(f"\n  (這是 dry run 模式，沒有實際更新資料庫)")
        print(f"{'=' * 60}\n")


def main():
    """主函數"""
    parser = argparse.ArgumentParser(
        description='批次顏色正規化',
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
範例:
  # Dry run 模式（預設）- 處理前 100 筆
  python3 scripts/batch_normalize_colors.py --limit 100

  # 實際更新所有記錄
  python3 scripts/batch_normalize_colors.py --no-dry-run --limit 0

  # 只處理 iPhone
  python3 scripts/batch_normalize_colors.py --category iphone --no-dry-run

  # 處理前 1000 筆 iPad
  python3 scripts/batch_normalize_colors.py --category ipad --limit 1000 --no-dry-run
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
        default=100,
        help='處理的最大記錄數（預設: 100，設為 0 表示無限制）'
    )

    parser.add_argument(
        '--category',
        type=str,
        choices=['iphone', 'ipad', 'mac', 'watch', 'airpods'],
        help='只處理特定類別的記錄'
    )

    args = parser.parse_args()

    try:
        normalizer = BatchColorNormalizer()
        normalizer.process_batch(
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
