#!/usr/bin/env python3
"""
使用本地 LM Studio 和 Apple Catalog 來分析和補充數據庫中不完整的資料

此腳本會：
1. 從數據庫查詢資料不完整的記錄（缺少 capacity, color, 或 Mac 規格）
2. 載入 Apple Taiwan Catalog 作為參考資料
3. 使用 LM Studio API (qwen/qwen2.5-vl-7b) 來分析和補充資料
4. 更新數據庫中的記錄
"""

import os
import json
import sys
from typing import Dict, List, Optional, Any
from dataclasses import dataclass
import requests
from supabase import create_client, Client
from dotenv import load_dotenv
from color_normalization import normalize_color, build_color_lookup

# 載入環境變數 - 先嘗試 .env.local，再嘗試 .env
# 從項目根目錄（腳本所在目錄的上一層）載入
script_dir = os.path.dirname(os.path.abspath(__file__))
project_root = os.path.dirname(script_dir)

env_local_path = os.path.join(project_root, '.env.local')
env_path = os.path.join(project_root, '.env')

if os.path.exists(env_local_path):
    load_dotenv(env_local_path)
    print(f"✓ 已載入環境變數: .env.local")
elif os.path.exists(env_path):
    load_dotenv(env_path)
    print(f"✓ 已載入環境變數: .env")
else:
    load_dotenv()  # 嘗試預設行為

# 配置
LM_STUDIO_URL = "http://localhost:1234/v1/chat/completions"
MODEL_NAME = "qwen/qwen2.5-vl-7b"
CATALOG_PATH = os.path.join(project_root, "apple_tw_2015-2025-10-03.json")

# Supabase 配置 - 支持多種環境變數名稱
SUPABASE_URL = os.getenv("SUPABASE_URL") or os.getenv("NEXT_PUBLIC_SUPABASE_URL")
SUPABASE_SERVICE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY") or os.getenv("SUPABASE_SERVICE_KEY")


@dataclass
class IncompleteRecord:
    """不完整的記錄"""
    id: str
    post_url: str
    category: str
    model: Optional[str]
    capacity: Optional[int]
    color_raw: Optional[str]
    color_series: Optional[str]
    color_family: Optional[str]
    chip: Optional[str]
    ram_gb: Optional[int]
    ssd_gb: Optional[int]
    year: Optional[int]
    raw_title: str
    raw_content: Optional[str]
    overall_confidence: float


class DataCompleter:
    """資料補充器"""

    def __init__(self):
        """初始化"""
        # 驗證配置
        if not SUPABASE_URL or not SUPABASE_SERVICE_KEY:
            raise ValueError("請設置 SUPABASE_URL 和 SUPABASE_SERVICE_ROLE_KEY 環境變數")

        # 初始化 Supabase 客戶端
        self.supabase: Client = create_client(SUPABASE_URL, SUPABASE_SERVICE_KEY)

        # 載入 Apple Catalog
        self.catalog = self._load_catalog()

        print(f"✓ 已連接到 Supabase")
        print(f"✓ 已載入 Apple Catalog ({len(self.catalog)} 個產品類別)")

    def _load_catalog(self) -> Dict[str, List[Dict]]:
        """載入 Apple Catalog JSON"""
        try:
            with open(CATALOG_PATH, 'r', encoding='utf-8') as f:
                data = json.load(f)
                # 移除 meta，只保留產品資料
                return {k: v for k, v in data.items() if k != 'meta'}
        except FileNotFoundError:
            raise FileNotFoundError(f"找不到 Apple Catalog 文件: {CATALOG_PATH}")

    def query_incomplete_records(self, limit: int = 50, process_all: bool = False, force_reanalyze: bool = False, confidence_threshold: Optional[float] = None) -> List[IncompleteRecord]:
        """查詢記錄（支持分頁以突破 1000 筆限制）

        Args:
            limit: 最大記錄數（0 表示無限制）
            process_all: 如果為 True，查詢所有記錄；否則只查詢不完整的記錄
            force_reanalyze: 如果為 True，忽略 last_analyzed_at，重新分析所有記錄
            confidence_threshold: 如果設置，只查詢 overall_confidence < threshold 的記錄

        不完整的定義：
        1. capacity 為 NULL (非 AirPods, Watch)
        2. color_raw 為 NULL
        3. Mac 類別但缺少 chip, ram_gb, ssd_gb 或 year
        4. overall_confidence < confidence_threshold（如果設置）
        """
        results = []
        seen_ids = set()
        page_size = 1000  # Supabase 默認限制

        # 如果設置了 confidence_threshold，查詢低信心度記錄
        if confidence_threshold is not None:
            print(f"  模式: 處理信心度低於 {confidence_threshold} 的記錄")
            if not force_reanalyze:
                print("  篩選: 只處理未分析過的記錄 (last_analyzed_at IS NULL)")
            if limit == 0:
                print("  數量限制: 無限制（使用分頁查詢所有符合條件的記錄）")

            offset = 0
            while True:
                try:
                    query = self.supabase.table('listings').select('*')
                    query = query.lt('overall_confidence', confidence_threshold)
                    # 如果不是強制重新分析，只選取 last_analyzed_at 為 NULL 的記錄
                    if not force_reanalyze:
                        query = query.is_('last_analyzed_at', 'null')
                    query = query.order('post_time', desc=True)
                    # 使用 range 實現分頁
                    query = query.range(offset, offset + page_size - 1)

                    response = query.execute()

                    if not response.data:
                        break  # 沒有更多數據

                    # 添加到結果
                    for record in response.data:
                        results.append(IncompleteRecord(
                            id=record['id'],
                            post_url=record['post_url'],
                            category=record['category'],
                            model=record.get('model'),
                            capacity=record.get('capacity'),
                            color_raw=record.get('color_raw'),
                            color_series=record.get('color_series'),
                            color_family=record.get('color_family'),
                            chip=record.get('chip'),
                            ram_gb=record.get('ram_gb'),
                            ssd_gb=record.get('ssd_gb'),
                            year=record.get('year'),
                            raw_title=record['raw_title'],
                            raw_content=record.get('raw_content'),
                            overall_confidence=record['overall_confidence']
                        ))

                    # 檢查是否達到 limit
                    if limit > 0 and len(results) >= limit:
                        return results[:limit]

                    # 如果返回的數據少於 page_size，說明已經是最後一頁
                    if len(response.data) < page_size:
                        break

                    offset += page_size
                    print(f"  已查詢 {len(results)} 筆記錄...")

                except Exception as e:
                    print(f"⚠ 查詢錯誤 (offset={offset}): {e}")
                    break

            # 如果有 limit > 0，返回限制數量
            if limit > 0:
                return results[:limit]
            return results

        if process_all:
            # 查詢所有記錄（使用分頁）
            print("  模式: 處理所有記錄")
            if not force_reanalyze:
                print("  篩選: 只處理未分析過的記錄 (last_analyzed_at IS NULL)")
            if limit == 0:
                print("  數量限制: 無限制（使用分頁查詢所有符合條件的記錄）")

            offset = 0
            while True:
                try:
                    query = self.supabase.table('listings').select('*')
                    # 如果不是強制重新分析，只選取 last_analyzed_at 為 NULL 的記錄
                    if not force_reanalyze:
                        query = query.is_('last_analyzed_at', 'null')
                    query = query.order('post_time', desc=True)
                    # 使用 range 實現分頁
                    query = query.range(offset, offset + page_size - 1)

                    response = query.execute()

                    if not response.data:
                        break  # 沒有更多數據

                    # 添加到結果
                    for record in response.data:
                        results.append(IncompleteRecord(
                            id=record['id'],
                            post_url=record['post_url'],
                            category=record['category'],
                            model=record.get('model'),
                            capacity=record.get('capacity'),
                            color_raw=record.get('color_raw'),
                            color_series=record.get('color_series'),
                            color_family=record.get('color_family'),
                            chip=record.get('chip'),
                            ram_gb=record.get('ram_gb'),
                            ssd_gb=record.get('ssd_gb'),
                            year=record.get('year'),
                            raw_title=record['raw_title'],
                            raw_content=record.get('raw_content'),
                            overall_confidence=record['overall_confidence']
                        ))

                    # 檢查是否達到 limit
                    if limit > 0 and len(results) >= limit:
                        return results[:limit]

                    # 如果返回的數據少於 page_size，說明已經是最後一頁
                    if len(response.data) < page_size:
                        break

                    offset += page_size
                    print(f"  已查詢 {len(results)} 筆記錄...")

                except Exception as e:
                    print(f"⚠ 查詢錯誤 (offset={offset}): {e}")
                    break
        else:
            # 只查詢不完整的記錄（使用分頁）
            print("  模式: 只處理不完整的記錄")
            if not force_reanalyze:
                print("  篩選: 只處理未分析過的記錄 (last_analyzed_at IS NULL)")
            if limit == 0:
                print("  數量限制: 無限制（使用分頁查詢所有符合條件的記錄）")

            # 定義三個查詢的構建函數
            def build_queries():
                queries = []

                # 查詢 1: 缺少 capacity 的記錄（排除 AirPods 和 Watch）
                query1 = self.supabase.table('listings').select('*').is_('capacity', 'null').not_.in_('category', ['airpods', 'watch'])
                if not force_reanalyze:
                    query1 = query1.is_('last_analyzed_at', 'null')
                query1 = query1.order('post_time', desc=True)
                queries.append(('缺少容量', query1))

                # 查詢 2: 缺少 color 的記錄
                query2 = self.supabase.table('listings').select('*').is_('color_raw', 'null')
                if not force_reanalyze:
                    query2 = query2.is_('last_analyzed_at', 'null')
                query2 = query2.order('post_time', desc=True)
                queries.append(('缺少顏色', query2))

                # 查詢 3: Mac 缺少規格的記錄
                query3 = self.supabase.table('listings').select('*').eq('category', 'mac').or_('chip.is.null,ram_gb.is.null,ssd_gb.is.null,year.is.null')
                if not force_reanalyze:
                    query3 = query3.is_('last_analyzed_at', 'null')
                query3 = query3.order('post_time', desc=True)
                queries.append(('Mac缺少規格', query3))

                return queries

            # 對每個查詢執行分頁查詢
            for query_name, base_query in build_queries():
                offset = 0
                query_results = 0

                while True:
                    try:
                        # 應用分頁
                        query = base_query.range(offset, offset + page_size - 1)
                        response = query.execute()

                        if not response.data:
                            break  # 沒有更多數據

                        # 添加到結果（去重）
                        for record in response.data:
                            if record['id'] not in seen_ids:
                                results.append(IncompleteRecord(
                                    id=record['id'],
                                    post_url=record['post_url'],
                                    category=record['category'],
                                    model=record.get('model'),
                                    capacity=record.get('capacity'),
                                    color_raw=record.get('color_raw'),
                                    color_series=record.get('color_series'),
                                    color_family=record.get('color_family'),
                                    chip=record.get('chip'),
                                    ram_gb=record.get('ram_gb'),
                                    ssd_gb=record.get('ssd_gb'),
                                    year=record.get('year'),
                                    raw_title=record['raw_title'],
                                    raw_content=record.get('raw_content'),
                                    overall_confidence=record['overall_confidence']
                                ))
                                seen_ids.add(record['id'])
                                query_results += 1

                        # 檢查是否達到整體 limit
                        if limit > 0 and len(results) >= limit:
                            return results[:limit]

                        # 如果返回的數據少於 page_size，說明已經是最後一頁
                        if len(response.data) < page_size:
                            break

                        offset += page_size

                    except Exception as e:
                        print(f"⚠ 查詢錯誤 ({query_name}, offset={offset}): {e}")
                        break

                if query_results > 0:
                    print(f"  {query_name}: 已查詢 {query_results} 筆記錄")

        # 如果有 limit > 0，在合併後再次限制（防止多個查詢加起來超過 limit）
        if limit > 0:
            return results[:limit]
        return results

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

    def analyze_with_llm(self, record: IncompleteRecord, reanalyze_all: bool = False) -> Optional[Dict[str, Any]]:
        """使用 LM Studio API 分析記錄並補充資料（包含顏色正規化）

        Args:
            record: 記錄資料
            reanalyze_all: 如果為 True，重新分析所有欄位（包括已有資料的）
        """

        # 獲取相關的產品 catalog
        category_catalog = self._get_category_catalog(record.category)

        # 構建 prompt
        missing_fields = []
        existing_fields = []

        # 檢查 model（永遠包含，以修正錯誤）
        if reanalyze_all or not record.model:
            missing_fields.append('model (型號)')
        elif record.model:
            existing_fields.append(f'model: {record.model}')

        # 檢查 capacity
        if not record.capacity and record.category not in ['airpods', 'watch']:
            missing_fields.append('capacity (容量)')
        elif record.capacity:
            existing_fields.append(f'capacity: {record.capacity}')

        # 檢查顏色
        if not record.color_raw:
            missing_fields.append('color_raw (原始顏色)')
        elif record.color_raw:
            existing_fields.append(f'color_raw: {record.color_raw}')

        # Mac 特定欄位
        if record.category == 'mac':
            if not record.chip:
                missing_fields.append('chip (晶片)')
            elif record.chip:
                existing_fields.append(f'chip: {record.chip}')

            if not record.ram_gb:
                missing_fields.append('ram_gb (記憶體GB)')
            elif record.ram_gb:
                existing_fields.append(f'ram_gb: {record.ram_gb}')

            if not record.ssd_gb:
                missing_fields.append('ssd_gb (儲存空間GB)')
            elif record.ssd_gb:
                existing_fields.append(f'ssd_gb: {record.ssd_gb}')

            if not record.year:
                missing_fields.append('year (年份)')
            elif record.year:
                existing_fields.append(f'year: {record.year}')

        if not missing_fields and not reanalyze_all:
            return None

        # 建立 prompt
        existing_info = '\n'.join([f'  - {field}' for field in existing_fields]) if existing_fields else '  (無)'

        prompt = f"""你是一個 Apple 產品規格分析專家。請根據以下資訊分析並{'重新確認所有' if reanalyze_all else '補充缺失的'}產品規格。

**產品類別**: {record.category}
**標題**: {record.raw_title}
**內容**: {record.raw_content or '無'}

**已存在的資料**:
{existing_info}

**需要{'重新確認或' if reanalyze_all else ''}補充的欄位**: {', '.join(missing_fields)}

**Apple Taiwan 官方產品目錄（完整列表，請參考以確保型號正確）**:
```json
{json.dumps(category_catalog, ensure_ascii=False, indent=2)}
```

請根據標題和內容，推斷{'所有' if reanalyze_all else '缺失的'}產品規格。請以 JSON 格式回應。

回應格式範例：
{{
  "model": "iPhone 15 Pro",  // 完整型號，必須準確區分 Pro/Pro Max/Plus/Mini
  "capacity": 256,  // GB 為單位
  "color_raw": "太空黑色",  // 只需提供原始顏色，系統會自動正規化
  "chip": "M2",  // Mac 才需要
  "ram_gb": 16,  // Mac 才需要
  "ssd_gb": 512,  // Mac 才需要
  "year": 2023,  // Mac 才需要
  "confidence": 0.85  // 0-1 之間，表示推斷的信心程度
}}

注意：color_series 和 color_family 會由系統自動處理，你只需提供 color_raw。

**重要規則**:
1. {'所有欄位都要填寫' if reanalyze_all else '只填寫缺失的欄位'}
2. model 必須完整且準確，例如：
   - "iPhone 15 Pro Max" 不是 "iPhone 15"
   - "iPhone 15 Pro" 不是 "iPhone 15"
   - "MacBook Pro 14-inch" 不是 "MacBook Pro"
3. capacity 必須是數字 (GB)，例如 128, 256, 512, 1024 (1TB=1024GB)
4. color_raw 必須是繁體中文顏色名稱，例如："太空灰色", "銀色", "金色" 等
5. 如果無法從資訊中推斷，該欄位設為 null
6. confidence 表示整體推斷的信心程度

請直接回傳 JSON，不要加任何解釋："""

        try:
            # 呼叫 LM Studio API
            response = requests.post(
                LM_STUDIO_URL,
                json={
                    "model": MODEL_NAME,
                    "messages": [
                        {"role": "system", "content": "你是一個專業的 Apple 產品規格分析助手。請嚴格按照要求以 JSON 格式回應，不要加任何額外的文字說明。"},
                        {"role": "user", "content": prompt}
                    ],
                    "temperature": 0.3,  # 降低溫度以獲得更確定的結果
                    "max_tokens": 500
                },
                timeout=60
            )

            if response.status_code != 200:
                print(f"⚠ LM Studio API 錯誤 {response.status_code}: {response.text}")
                return None

            result = response.json()
            content = result['choices'][0]['message']['content'].strip()

            # 嘗試解析 JSON
            # 移除可能的 markdown 代碼塊標記
            if content.startswith('```json'):
                content = content[7:]
            if content.startswith('```'):
                content = content[3:]
            if content.endswith('```'):
                content = content[:-3]
            content = content.strip()

            parsed = json.loads(content)

            # 如果 LLM 返回了 color_raw，進行顏色正規化
            if parsed.get('color_raw'):
                # 找到對應的產品 catalog entry 以獲取顏色列表
                catalog_colors = None
                if parsed.get('model'):
                    # 從 category_catalog 中找到匹配的產品
                    for product in category_catalog:
                        if product.get('product') == parsed['model']:
                            catalog_colors = product.get('colors', [])
                            break

                # 執行顏色正規化
                text = f"{record.raw_title} {record.raw_content or ''}"
                color_result = normalize_color(
                    raw_color=parsed['color_raw'],
                    text=text,
                    catalog_colors=catalog_colors
                )

                # 更新結果
                parsed['color_series'] = color_result['series']
                parsed['color_family'] = color_result['family']

                # 如果成功匹配到 catalog 顏色，提高信心度
                if color_result['match_method'] == 'catalog':
                    if 'confidence' in parsed:
                        parsed['confidence'] = min(1.0, parsed['confidence'] + 0.1)

            return parsed

        except requests.exceptions.Timeout:
            print(f"⚠ LM Studio API 超時")
            return None
        except requests.exceptions.RequestException as e:
            print(f"⚠ LM Studio API 請求錯誤: {e}")
            return None
        except json.JSONDecodeError as e:
            print(f"⚠ 無法解析 LLM 回應為 JSON: {e}")
            print(f"回應內容: {content}")
            return None
        except Exception as e:
            print(f"⚠ 未預期的錯誤: {e}")
            return None

    def _calculate_normalized_key(self, record: IncompleteRecord, updates: Dict[str, Any]) -> Optional[str]:
        """計算 normalized_key

        Args:
            record: 原始記錄
            updates: 更新的欄位

        Returns:
            計算後的 normalized_key，如果無法計算則返回 None
        """
        # 合併原始記錄和更新
        category = record.category
        model = updates.get('model') or record.model
        capacity = updates.get('capacity') or record.capacity
        chip = updates.get('chip') or record.chip
        ram_gb = updates.get('ram_gb') or record.ram_gb
        ssd_gb = updates.get('ssd_gb') or record.ssd_gb
        year = updates.get('year') or record.year

        # 根據不同類別生成 normalized_key
        if category == 'iphone':
            # iphone::{model}::{capacity}
            if model and capacity:
                return f"iphone::{model}::{capacity}"
        elif category == 'ipad':
            # ipad::{model}
            if model:
                return f"ipad::{model}"
        elif category == 'watch':
            # watch::{model}
            if model:
                return f"watch::{model}"
        elif category == 'airpods':
            # airpods::{model}
            if model:
                return f"airpods::{model}"
        elif category == 'mac':
            # mac::{model}::{chip}::{ram_gb}::{ssd_gb}::{year}
            if model and chip and ram_gb and ssd_gb and year:
                return f"mac::{model}::{chip}::{ram_gb}::{ssd_gb}::{year}"

        return None

    def update_record(self, record_id: str, record: IncompleteRecord, updates: Dict[str, Any]) -> bool:
        """更新數據庫記錄

        Args:
            record_id: 記錄 ID
            record: 原始記錄資料
            updates: 要更新的欄位
        """
        try:
            # 將 confidence 欄位映射到 overall_confidence
            # 同時清理空字符串，將其轉換為 None（避免 PostgreSQL integer 類型錯誤）
            updates_copy = {}
            for k, v in updates.items():
                if k == 'confidence':
                    # LLM 返回的 confidence 應該更新到 overall_confidence
                    updates_copy['overall_confidence'] = v
                else:
                    # 如果值是空字符串，轉換為 None（特別針對 integer 欄位）
                    if v == "":
                        updates_copy[k] = None
                    else:
                        updates_copy[k] = v

            if not updates_copy:
                return False

            # 重新計算 normalized_key（如果相關欄位有變更）
            if any(field in updates_copy for field in ['model', 'capacity', 'chip', 'ram_gb', 'ssd_gb', 'year']):
                normalized_key = self._calculate_normalized_key(record, updates_copy)
                if normalized_key:
                    updates_copy['normalized_key'] = normalized_key
                    print(f"  → 重新計算 normalized_key: {normalized_key}")

            # 設置 last_analyzed_at 為當前時間（UTC）
            from datetime import datetime, timezone
            updates_copy['last_analyzed_at'] = datetime.now(timezone.utc).isoformat()

            response = self.supabase.table('listings').update(updates_copy).eq('id', record_id).execute()
            return True
        except Exception as e:
            print(f"⚠ 更新記錄錯誤 ({record_id}): {e}")
            return False

    def process_records(self, dry_run: bool = True, limit: int = 50, process_all: bool = False, force_reanalyze: bool = False, confidence_threshold: Optional[float] = None):
        """處理記錄

        Args:
            dry_run: 如果為 True，只顯示結果不實際更新
            limit: 處理的最大記錄數（0 表示無限制）
            process_all: 如果為 True，處理所有記錄並重新分析
            force_reanalyze: 如果為 True，忽略 last_analyzed_at，重新分析所有記錄
            confidence_threshold: 如果設置，只處理 overall_confidence < threshold 的記錄
        """
        print(f"\n{'=' * 60}")
        limit_text = "無限制" if limit == 0 else str(limit)

        # 確定處理模式
        if confidence_threshold is not None:
            mode_text = f"信心度低於 {confidence_threshold} 的"
        elif process_all:
            mode_text = "所有"
        else:
            mode_text = "不完整的"

        print(f"開始處理{mode_text}記錄 (limit={limit_text}, dry_run={dry_run})")
        if force_reanalyze:
            print("強制重新分析模式: 會重新處理已分析過的記錄")
        print(f"{'=' * 60}\n")

        # 查詢記錄
        print(f"正在查詢{mode_text}記錄...")
        records = self.query_incomplete_records(
            limit=limit,
            process_all=process_all,
            force_reanalyze=force_reanalyze,
            confidence_threshold=confidence_threshold
        )

        if not records:
            print("✓ 沒有找到不完整的記錄")
            return

        print(f"找到 {len(records)} 筆不完整的記錄\n")

        # 處理每筆記錄
        success_count = 0
        skip_count = 0
        error_count = 0

        for i, record in enumerate(records, 1):
            print(f"\n[{i}/{len(records)}] 處理記錄: {record.id}")
            print(f"  類別: {record.category}")
            print(f"  型號: {record.model}")
            print(f"  當前信心度: {record.overall_confidence:.2%}")
            print(f"  標題: {record.raw_title[:60]}...")

            # 使用 LLM 分析
            # 如果是低信心度模式或處理所有記錄，則重新分析所有欄位
            should_reanalyze_all = process_all or (confidence_threshold is not None)
            print(f"  正在使用 LM Studio 分析{'（重新分析所有欄位）' if should_reanalyze_all else ''}...")
            result = self.analyze_with_llm(record, reanalyze_all=should_reanalyze_all)

            if not result:
                print(f"  ✗ 無法分析此記錄{'（或所有欄位已完整）' if not process_all else ''}")
                skip_count += 1
                continue

            # 顯示分析結果
            confidence = result.get('confidence', 0)
            print(f"  推斷結果 (信心度: {confidence:.2%}):")
            for key, value in result.items():
                if key != 'confidence' and value is not None:
                    print(f"    {key}: {value}")

            # 顯示將會計算的 normalized_key（如果相關欄位有變更）
            if any(field in result for field in ['model', 'capacity', 'chip', 'ram_gb', 'ssd_gb', 'year']):
                normalized_key = self._calculate_normalized_key(record, result)
                if normalized_key:
                    print(f"  → 將更新 normalized_key: {normalized_key}")

            # 更新記錄
            if not dry_run:
                if self.update_record(record.id, record, result):
                    print(f"  ✓ 已更新記錄")
                    success_count += 1
                else:
                    print(f"  ✗ 更新失敗")
                    error_count += 1
            else:
                print(f"  → (dry run 模式，不實際更新)")
                success_count += 1

        # 顯示摘要
        print(f"\n{'=' * 60}")
        print(f"處理完成摘要:")
        print(f"  總計: {len(records)} 筆")
        print(f"  成功: {success_count} 筆")
        print(f"  跳過: {skip_count} 筆")
        print(f"  失敗: {error_count} 筆")
        if dry_run:
            print(f"\n  (這是 dry run 模式，沒有實際更新資料庫)")
        print(f"{'=' * 60}\n")


def main():
    """主函數"""
    import argparse

    parser = argparse.ArgumentParser(
        description='使用 LM Studio 補充數據庫中不完整的資料',
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
範例:
  # Dry run 模式（不實際更新）- 預設
  python complete_incomplete_data.py

  # Dry run 模式，處理 10 筆記錄
  python complete_incomplete_data.py --limit 10

  # 實際更新資料庫，處理 5 筆記錄
  python complete_incomplete_data.py --no-dry-run --limit 5

  # 實際更新資料庫，處理所有記錄（無限制）
  python complete_incomplete_data.py --no-dry-run --limit 0

  # 處理信心度低於 1.0 的記錄（重新驗證所有非完美記錄）
  python complete_incomplete_data.py --low-confidence 1.0 --no-dry-run --limit 0

  # Dry run 模式，檢查前 20 筆信心度低於 0.8 的記錄
  python complete_incomplete_data.py --low-confidence 0.8 --limit 20

  # 強制重新分析所有信心度低於 1.0 的記錄（包括已分析過的）
  python complete_incomplete_data.py --low-confidence 1.0 --force-reanalyze --no-dry-run --limit 0

  # 或使用 run.sh 包裝腳本
  ./run.sh --all --no-dry-run --limit 0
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
        default=50,
        help='處理的最大記錄數（預設: 50，設為 0 表示無限制）'
    )

    parser.add_argument(
        '--all',
        action='store_true',
        default=False,
        help='處理所有記錄（不只是不完整的），並重新分析所有欄位（包括 model）'
    )

    parser.add_argument(
        '--force-reanalyze',
        action='store_true',
        default=False,
        help='強制重新分析所有記錄（包括已分析過的）。通常不需要使用，除非修改了分析邏輯'
    )

    parser.add_argument(
        '--low-confidence',
        type=float,
        metavar='THRESHOLD',
        help='只處理信心度低於指定閾值的記錄（例如 1.0 表示處理所有非完美信心度的記錄）'
    )

    args = parser.parse_args()

    try:
        completer = DataCompleter()
        completer.process_records(
            dry_run=args.dry_run,
            limit=args.limit,
            process_all=args.all,
            force_reanalyze=args.force_reanalyze,
            confidence_threshold=args.low_confidence
        )
    except KeyboardInterrupt:
        print("\n\n已中斷")
        sys.exit(0)
    except Exception as e:
        print(f"\n錯誤: {e}")
        sys.exit(1)


if __name__ == '__main__':
    main()
