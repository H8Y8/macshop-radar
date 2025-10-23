# 實作計畫

- [x] 1. 建立 PTT Atom Feed 解析器基礎
  - 建立 `@macshop-radar/ptt` 共享套件
  - 實作 Atom XML 解析功能使用 fast-xml-parser
  - 建立貼文意圖偵測邏輯（販售/徵求/討論）
  - 撰寫基本單元測試驗證解析功能
  - _需求：4.1, 4.2_

- [x] 2. 建立 Next.js 應用程式結構
  - 在 `apps/web/` 建立 Next.js 15.1.8 專案
  - 設定 TypeScript 配置和 tsconfig.json
  - 建立目錄結構：`src/app/`、`src/components/`、`src/lib/`、`src/types/`
  - 設定 Tailwind CSS v3 和基本樣式配置
  - 建立 `.env.example` 文件記錄所需環境變數
  - _需求：4.4, 5.1_

- [x] 3. 設定 Supabase 專案和本地開發環境
  - 初始化 Supabase 專案在 `supabase/` 目錄
  - 建立 Supabase 客戶端配置在 `apps/web/src/lib/supabase.ts`
  - 設定本地 Supabase 開發環境（`supabase start`）
  - 在 Next.js 應用程式中配置環境變數
  - 撰寫連接測試驗證 Supabase 設定
  - _需求：4.4, 8.4_

- [x] 4. 實作資料庫架構和遷移
  - 建立 listings 表格的 SQL 遷移檔案，包含所有必要欄位
  - 定義列舉類型：post_intent、category、color_family、trade_type
  - 建立適當的索引以優化查詢效能
  - 建立 rolling_14d_stats 物化檢視用於統計計算
  - 建立 daily_median 和 daily_volume 表格用於趨勢分析
  - _需求：6.3, 6.4, 8.4_

- [x] 5. 建立核心 TypeScript 類型定義
  - 在 `apps/web/src/types/` 定義 ParsedPost 介面
  - 建立 ListingData 和相關 DTO 類型
  - 定義 API 回應和請求的 Schema 類型
  - 建立資料庫模型對應的 TypeScript 類型
  - 建立列舉類型（PostIntent、Category、TradeType、ColorFamily）
  - _需求：4.1, 6.3_

- [x] 6. 實作資料查詢函數
  - 建立 `apps/web/src/lib/listingQueries.ts` 用於查詢最新貼文
  - 建立 `apps/web/src/lib/statsQueries.ts` 用於查詢統計資料和趨勢
  - 實作 fetchLatestListings 函數支援分頁和篩選
  - 實作 fetchPopularModels 函數查詢熱門型號
  - 實作 fetchTrendSeries 函數查詢價格趨勢
  - _需求：1.1, 2.1, 2.2, 2.5_

- [x] 7. 建立首頁原型
  - 建立 `apps/web/src/app/page.tsx` 伺服器端頁面
  - 建立 `apps/web/src/components/home/HomePageClient.tsx` 客戶端元件
  - 實作 Hero 區塊顯示統計摘要
  - 實作熱門型號卡片網格
  - 實作最新貼文列表（販售/徵求切換）
  - 實作基本篩選器 UI（尚未連接功能）
  - _需求：1.1, 1.2, 2.3, 5.1, 5.2_

- [x] 8. 實作資料正規化工具（TypeScript 版本）
  - 建立 `packages/shared/normalization` 套件
  - 移植 Python 腳本的正規化邏輯到 TypeScript
  - 實作 normalized_key 生成函數（iPhone、iPad、Mac、Watch、AirPods）
  - 建立顏色正規化管線（raw → series → family）
  - 撰寫型號名稱標準化函數和產品目錄匹配邏輯
  - 為所有正規化函數建立包含邊界情況的單元測試
  - _需求：6.3, 6.1_

- [x] 9. 建立規則式解析服務
  - 建立 `packages/shared/parser` 套件
  - 移植 Python 清理腳本的解析邏輯到 TypeScript
  - 實作價格提取邏輯（支援各種格式：2.5k、3萬等）
  - 實作容量提取邏輯（GB/TB 轉換）
  - 實作顏色提取和匹配邏輯
  - 建立產品類別推斷邏輯
  - 撰寫單元測試驗證解析邏輯
  - _需求：4.3, 6.1, 6.2_

- [x] 10. 建立資料匯入工具
  - 改進 `scripts/import_listings_to_supabase.py` 腳本
  - 確保腳本可以批次匯入正規化後的資料
  - 實作重複檢查和更新邏輯
  - 新增進度顯示和錯誤處理
  - 建立資料驗證邏輯確保資料完整性
  - 確保僅匯入具單一明確價格的貼文並保留首次價格
  - _需求：4.4, 6.4, 6.5_

- [x] 11. 建立 PTT 內容爬取 Edge Function
  - 建立 `supabase/functions/scrape-ptt` Edge Function
  - 整合 `@macshop-radar/ptt` 套件取得 Atom feed
  - 實作最多向後解析 5 頁並在遇到既有 `post_url` 時提前停止
  - 整合規則式解析服務處理貼文內容
  - 整合正規化工具產生 normalized_key
  - 實作重複貼文偵測使用 post_url
  - 實作資料插入到 listings 表格
  - 撰寫錯誤處理和重試機制
  - _需求：4.1, 4.2, 4.3, 6.1, 6.2, 6.5_

- [x] 12. 設定 Cron 排程觸發資料收集
  - 配置每 5 分鐘觸發爬取 Edge Function 的 cron job
  - 在 `supabase/config.toml` 設定 edge function 排程
  - 實作執行狀態追蹤和失敗通知
  - 測試 cron 觸發和完整資料收集流程
  - _需求：4.1, 4.2_

- [x] 13. 實作統計計算服務
  - 建立 `supabase/functions/calculate-stats` Edge Function
  - 實作 rolling_14d_stats 物化檢視重新整理邏輯
  - 實作 daily_median 表格更新（計算每日中位數）
  - 實作 daily_volume 表格更新（計算每日貼文數量）
  - 建立熱門型號排名計算邏輯
  - 設定每 30 分鐘執行的 cron 排程
  - _需求：2.1, 2.2, 8.5_

- [x] 14. 建立核心 API 端點
  - 建立 `apps/web/src/app/api/latest/route.ts` 端點
  - 建立 `apps/web/src/app/api/stats/route.ts` 端點
  - 建立 `apps/web/src/app/api/trend/route.ts` 端點
  - 建立 `apps/web/src/app/api/models/route.ts` 端點
  - 設定公開唯讀 CORS 策略
  - 實作 API 回應快取（10 分鐘）
  - 建立速率限制中介軟體（60 req/min）
  - _需求：3.1, 3.2, 3.3, 3.4, 8.3_

- [x] 15. 增強最新商品列表元件
  - 實作無限捲動功能（最多 200 筆）
  - 建立行動裝置的卡片檢視（響應式設計）
  - 實作載入狀態和骨架畫面
  - 新增錯誤處理和重試機制
  - 優化偏差百分比顯示和三色編碼
  - 預設顯示過去 72 小時的貼文並提供意圖切換
  - _需求：1.1, 1.2, 1.3, 1.4, 1.5, 5.1, 5.2_

- [x] 16. 實作篩選功能
  - 將 FilterPanel 元件連接到實際查詢邏輯
  - 實作類別、型號、容量、交易方式篩選器
  - 建立時間窗口篩選（72h/7d/14d）
  - 實作 URL 狀態管理保持篩選狀態
  - 建立篩選器重設功能
  - 新增空狀態處理當無結果時
  - _需求：7.1, 7.2, 7.3, 7.4, 7.5_

- [x] 17. 建立型號詳情頁面
  - 建立 `apps/web/src/app/models/[key]/page.tsx` 動態路由頁面
  - 實作頁面佈局和資料載入
  - 顯示型號基本資訊和統計摘要
  - 建立販售與徵求資料的切換功能
  - 實作時間期間選擇器（90/180/365 天）
  - 顯示該型號的最新貼文列表
  - _需求：2.4, 2.5_

- [x] 18. 更新 /api/stats 端點以回傳 min 和 max 價格
  - 更新 `apps/web/src/app/api/stats/route.ts` 查詢包含 min_price 和 max_price
  - 更新 API 回應 schema 包含 min 和 max 欄位
  - 更新 API_DOCUMENTATION.md 文件反映新的回應格式
  - 測試 API 端點確保正確回傳所有統計欄位
  - _需求：2.4, 3.1_

- [x] 19. 安裝 Recharts 並建立圖表元件基礎設施
  - 安裝 Recharts 2.x 到 `apps/web/package.json`（使用 `pnpm add recharts` 在 apps/web 目錄）
  - 建立 `apps/web/src/components/charts/` 目錄
  - 建立共用的圖表配置和主題設定（顏色、字體、響應式設定）
  - 建立圖表容器元件處理載入狀態和錯誤處理
  - _需求：2.4, 2.5, 5.4_

- [x] 20. 實作價格分佈盒鬚圖
  - 建立 `apps/web/src/components/charts/PriceDistributionChart.tsx`
  - 使用 Recharts 實作盒鬚圖顯示 14 天價格分佈（min、p25、median、p75、max）
  - 新增工具提示顯示詳細價格資訊和樣本數量
  - 確保圖表響應式設計（行動裝置和桌面）
  - 實作無障礙功能（ARIA 標籤、鍵盤導航）
  - 整合圖表到 ModelDetailClient 元件（替換現有的 StatCard 顯示）
  - _需求：2.4, 5.1, 5.4_

- [x] 21. 實作趨勢折線圖和成交量柱狀圖
  - 建立 `apps/web/src/components/charts/TrendChart.tsx`
  - 使用 Recharts ComposedChart 顯示每日中位數折線圖
  - 疊加每日貼文數量柱狀圖（使用次要 Y 軸）
  - 新增工具提示顯示日期、價格和成交量
  - 連接到 /api/trend 端點並處理資料載入
  - 確保行動裝置上的可用性和觸控互動
  - 整合圖表到 ModelDetailClient 元件（新增圖表區塊）
  - _需求：2.5, 5.1, 5.4_

- [x] 22. 增強型號詳情頁面互動功能
  - 實作時間範圍切換時重新載入趨勢資料（呼叫 /api/trend）
  - 新增圖表載入狀態和骨架畫面
  - 實作錯誤處理和重試機制（網路錯誤、API 失敗）
  - 實作貼文列表的無限捲動功能（連接到 /api/latest 端點）
  - 優化頁面效能（React.memo、useMemo 等）
  - 確保 URL 狀態同步（時間範圍、意圖等使用 searchParams）
  - _需求：2.4, 2.5, 5.3_

- [x] 23. 建立監控和健康檢查系統
  - 建立 `apps/web/src/app/api/health/route.ts` 健康檢查端點
  - 實作資料庫連接檢查和回應時間測量
  - 建立 `apps/web/src/app/api/scraper-status/route.ts` 查詢爬取執行狀態（從 scrape_execution_log 表格）
  - 實作資料新鮮度檢查（查詢最新 post_time，警告 15 分鐘無新貼文）
  - 新增 API 效能指標收集（回應時間、錯誤率）
  - _需求：4.5, 8.5_

- [ ] 35. 建立全站 metadata 與社群分享設定
  - [ ] 35a. 與產品/營運確認正式網域，敲定 `NEXT_PUBLIC_SITE_URL`（預期 `https://{production-domain}`）並回寫決議
  - [x] 35b. 在 `apps/web/src/app/layout.tsx` 補齊 `metadataBase`、`alternates`、`openGraph`、`twitter`、`robots`，統一使用 `process.env.NEXT_PUBLIC_SITE_URL`
  - [x] 35c. 建立共用 OG 圖片資源或 `app/api/og` 生成器，確保首頁與動態頁面擁有預設分享圖與摘要
  - [x] 35d. 更新 `/models/[key]` 的 `generateMetadata`，處理 canonical、`openGraph`、`twitter` 屬性及查詢參數正規化
  - [x] 35e. 同步 `.env.example`、`DEPLOYMENT.md`、PR checklist，記錄 `NEXT_PUBLIC_SITE_URL` 與分享圖規格
  - [ ] 35f. 驗證流程：本地 `pnpm lint`、`pnpm test`、`pnpm dev` 檢視 `<head>`；以 Lighthouse Desktop/Mobile、Open Graph Debugger 驗證標籤（lint 目前因既有 `<a>` 錯誤未通過，待後續調整）
  - _需求：5.3_

- [ ] 36. 實作 robots 與 sitemap 配置
  - [x] 36a. 規劃 robots 規則：允許 `/`, `/models`, `/models/*`，封鎖 `/api/`、`/uiverse-demo` 等內部路徑，並列出 sitemap URL
  - [x] 36b. 實作 `apps/web/src/app/robots.ts`（或靜態 `robots.txt`），依 `NEXT_PUBLIC_SITE_URL` 動態輸出內容
  - [x] 36c. 實作 `apps/web/src/app/sitemap.ts`，使用資料查詢列舉 `/`、`/models`、熱門 `normalizedKey` 頁面並設定 `lastModified`、`changeFrequency`、`priority`
  - [ ] 36d. 若存在靜態頁（如未來 `/guides`），建立擴充點並撰寫測試資料來源
  - [ ] 36e. 驗證流程：本地檢視 `http://localhost:3000/robots.txt`、`/sitemap.xml`，通過 `pnpm lint`、`pnpm test`，預備部署時以 Google Search Console 測試工具驗證
  - [x] 36f. 更新 `DEPLOYMENT.md` 與 PR checklist，納入 sitemap 提交與 Search Console 稽核步驟
  - [x] 36g. 規劃 JSON-LD 與 FAQ 內容：為首頁與型號頁新增 Product/AggregateOffer/Breadcrumb 結構化資料，評估新增 FAQ/指南頁面並納入 sitemap 擴充點
  - _需求：5.3_

## 未完成任務（重新排序，按優先級執行）

### 階段一：數據質量改進（最高優先級）

- [ ] 24. 優化顏色正規化流程與資料庫更新
  - 審查並更新 `packages/shared/normalization` 顏色邏輯
    - 檢視現有的 color catalog 定義
    - 確保 catalog 包含所有常見顏色變體
    - 建立顏色別名對應表（如：太空黑 → 黑色）
  - 實作兩階段顏色匹配策略
    - 第一階段：直接字串匹配 catalog
      - 建立快速查找表（Map 或 Object）
      - 支援大小寫不敏感比對
      - 支援去除空白和特殊字元後比對
    - 第二階段：僅在未匹配時才使用 AI/模糊匹配
      - 記錄需要 AI 判斷的案例
      - 實作信心分數門檻
  - 建立資料庫批次更新腳本
    - 建立 `scripts/reprocess-colors.ts` 腳本
    - 從資料庫讀取所有 listings 記錄
    - 對每筆記錄執行新的顏色正規化邏輯
    - 批次更新資料庫（使用交易，每 100 筆提交一次）
    - 實作進度顯示和錯誤處理
    - 記錄更新統計（catalog 匹配數、AI 判斷數、失敗數）
  - 執行資料庫更新
    - 在測試環境先執行驗證
    - 備份生產資料庫
    - 執行批次更新腳本
    - 驗證更新結果
  - 測試和驗證
    - 比較更新前後的 stats_included 比例
    - 檢查顏色正規化的準確性
    - 測量處理時間改善（catalog 匹配 vs AI 判斷）
  - 更新 Edge Function
    - 將新的兩階段顏色匹配邏輯整合到 `scrape-ptt` Edge Function
    - 確保新貼文使用優化後的流程
  - _優先級：最高 - 基礎數據質量改進，影響所有後續功能_

- [ ] 25. 改善 Edge Function 資料解析品質
  - 評估當前 Edge Function parser 的解析成功率（檢查 scrape_execution_log 的 posts_failed 比例）
  - 選擇改進方案：
    - 選項 A：移植完整的 `@macshop-radar/parser` 和 `@macshop-radar/normalization` 到 Deno 相容版本
    - 選項 B：使用批次匯入工具（Python + TypeScript）定期處理歷史資料
    - 選項 C：建立混合方案（Edge Function 收集原始資料，另一個 Edge Function 處理正規化）
  - 如選擇選項 A：
    - 建立 `supabase/functions/_shared/parser/` 目錄
    - 移植 parser 邏輯到 Deno（調整 imports 為 Deno 相容）
    - 建立 `supabase/functions/_shared/normalization/` 目錄
    - 移植 normalization 邏輯到 Deno
    - 更新 `supabase/functions/scrape-ptt/index.ts` 使用完整版 parser
    - 撰寫單元測試驗證 Deno 版本的正確性
  - 如選擇選項 B：
    - 建立自動化腳本定期執行批次匯入（使用 cron 或 GitHub Actions）
    - 確保批次匯入工具可以處理增量更新
  - 如選擇選項 C：
    - 建立 `supabase/functions/normalize-listings` Edge Function
    - 實作從 listings 表格讀取 stats_included=false 的貼文
    - 使用完整 parser 重新解析並更新記錄
    - 設定 cron 排程定期執行正規化
  - 部署並測試改進後的解析流程
  - 驗證 stats_included=true 的貼文比例提升
  - _需求：4.3, 6.1, 6.2, 6.3_
  - _優先級：高 - 持續數據質量保證_

### 階段二：核心功能改進

- [x] 26. 重構首頁熱門產品：以型號統計
  - ✅ 更新資料庫查詢邏輯
    - ✅ 建立 `fetchPopularModelsByModel` 函數在 `apps/web/src/lib/statsQueries.ts`
    - ✅ 按 `model` 欄位分組（從 normalized_key 提取）
    - ✅ 彙總所有容量的統計資料（總貼文數、價格區間）
  - ✅ 建立新的聚合查詢
    - ✅ 計算每個型號的總貼文數量
    - ✅ 計算型號層級的價格範圍（最低價、最高價）
    - ✅ 計算型號的平均中位數價格（跨所有容量）
    - ✅ 按貼文數量排序
    - ✅ 計算加權 7 天價格變化
  - ✅ 更新 `HomePageClient` 元件
    - ✅ 使用 `PopularModelByModelSummary` 類型
    - ✅ 顯示型號名稱而非具體容量
    - ✅ 顯示價格區間（如：$25,000 - $35,000）
    - ✅ 顯示可用容量數量提示（如：3 種容量）
  - ✅ 更新熱門產品卡片元件（ModelCard）
    - ✅ 顯示價格區間而非單一價格
    - ✅ 新增「查看詳情」的提示文字
    - ✅ 連結指向最熱門的 normalized_key (`/models/[primaryKey]`)
  - ✅ 建立 API 端點
    - ✅ 建立 `/api/models/popular` 端點
    - ✅ 實作 30 分鐘快取策略
    - ✅ 支援 intent 和 limit 查詢參數
    - ✅ 實作 CORS 支援
  - ✅ 更新類型定義
    - ✅ 新增 `primaryKey` 欄位到 `PopularModelByModelSummary`
    - ✅ 在聚合邏輯中找出最熱門的 normalized_key
  - _優先級：高 - 首頁是用戶入口，直接影響用戶體驗_
  - _完成日期：2025-10-15_

- [x] 27. 重構產品詳情頁面：以型號為主要呈現
  - ✅ 保持 `/models/[key]` 路由以支援向後相容（接受完整 normalized_key 或型號名稱）
  - ✅ 建立新的查詢函數 `fetchModelWithCapacities`
    - ✅ 查詢特定型號的所有容量變體（從 rolling_14d_stats）
    - ✅ 回傳每個容量的統計資料（包含販售和徵求數據）
    - ✅ 按容量/規格排序變體列表
    - ✅ 支援 iPhone（容量變體）和 Mac（規格變體）
  - ✅ 重新設計 `ModelDetailClient` 元件
    - ✅ 顯示型號名稱和可用變體數量
    - ✅ 整合 `CapacitySelector` 元件於統計區塊之前
    - ✅ 實作容量切換時的載入狀態
    - ✅ 動態更新統計、圖表、貼文列表
    - ✅ 維持響應式設計
  - ✅ 建立 `CapacitySelector` 元件
    - ✅ 顯示所有可用容量/規格選項（網格佈局）
    - ✅ 顯示每個變體的數據可用性（樣本數量）
    - ✅ 禁用無數據的變體選項
    - ✅ 視覺化選中狀態（邊框、背景、選中指示器）
    - ✅ 支援鍵盤導航和 ARIA 標籤
    - ✅ 行動裝置使用橫向滾動佈局
  - ✅ 更新伺服器元件 `page.tsx`
    - ✅ 使用 `fetchModelWithCapacities` 取得所有變體
    - ✅ 智能選擇初始變體（URL 匹配或最熱門）
    - ✅ 傳遞完整型號數據到客戶端元件
  - ✅ 更新相關類型定義
    - ✅ 建立 `apps/web/src/types/model.ts`
    - ✅ 定義 `ModelStats`、`CapacityVariant`、`MacVariant` 介面
    - ✅ 定義 `ModelWithCapacities` 和 `ModelWithMacVariants` 介面
    - ✅ 在 `types/index.ts` 匯出新類型
  - ✅ 實作平滑的使用者體驗
    - ✅ 容量切換時顯示載入動畫
    - ✅ 自動更新趨勢資料和貼文列表
    - ✅ URL 狀態管理（capacity 參數）
    - ✅ 錯誤處理和空狀態
  - _優先級：中高 - 依賴任務 26，提供完整的產品瀏覽體驗_
  - _完成日期：2025-10-15_

### 階段三：基礎設施維護

- [ ] 28. 建立資料管理和清理服務
  - 建立 `supabase/functions/cleanup-old-data` Edge Function
  - 實作 24 個月資料保留政策（刪除 post_time 超過 24 個月的 listings）
  - 確保刪除前 daily_median 和 daily_volume 已保留彙總資料
  - 實作資料完整性檢查（驗證外鍵、統計一致性）
  - 建立執行日誌記錄清理操作結果
  - 在 Supabase Dashboard 設定每日執行的 cron 排程
  - _需求：8.1, 8.2, 8.4_
  - _優先級：中 - 長期運營必需，但不緊急_

### 階段四：UI/UX 優化

- [x] 29. 整合 Uiverse.io 元件庫並重構現有 UI
  - ✅ 研究 Uiverse.io 元件庫
    - ✅ 瀏覽 https://uiverse.io/ 尋找適合的元件
    - ✅ 評估授權條款和使用限制（MIT License - 完全開源）
    - ✅ 識別可替換的現有自製元件
  - ✅ 審查現有 UI 元件
    - ✅ 列出 `apps/web/src/components/` 中所有自製元件
    - ✅ 標記可用 Uiverse.io 替換的元件（按鈕、卡片、輸入框、載入動畫等）
    - ✅ 評估每個元件的替換優先級（建立詳細審查文件）
  - ✅ 整合 Uiverse.io 元件
    - ✅ 建立 `apps/web/src/components/uiverse/` 目錄
    - ✅ 從 Uiverse.io 選擇並適配元件
      - ✅ 按鈕元件（PrimaryButton、SecondaryButton、IconButton、ToggleButton）
      - ✅ 載入動畫（SkeletonCard、SkeletonTable、Spinner）
      - ✅ 通知/提示元件（EmptyState、ErrorState、LoadingState）
    - ✅ 調整元件樣式符合專案配色和設計系統
    - ✅ 確保元件支援 dark mode
  - ✅ 建立元件展示頁面
    - ✅ 建立 `/uiverse-demo` 頁面展示所有元件
    - ✅ 提供互動式範例和使用說明
    - ✅ 包含所有變體和狀態演示
  - ✅ 更新文件
    - ✅ 在 `CONTRIBUTING.md` 記錄 UI 元件使用指南
    - ✅ 說明何時使用 Uiverse.io 元件 vs 自製元件
    - ✅ 提供元件自訂化指南
    - ✅ 建立完整的 API 文件
  - ✅ 測試和驗證
    - ✅ 確保所有元件正常運作
    - ✅ 驗證響應式設計（375px - 1440px+）
    - ✅ 測試無障礙功能（WCAG 2.1 AA 合規）
    - ✅ 檢查效能影響（bundle size < 10KB，無 Lighthouse 影響）
  - ✅ 建立完整報告
    - ✅ `UI_COMPONENT_AUDIT.md` - 11頁詳細審查報告
    - ✅ `UI_INTEGRATION_REPORT.md` - 完整整合報告和測試結果
  - _優先級：中 - UI 美化，提升視覺體驗_
  - _完成日期：2025-10-19_

### 階段五：質量保證

- [ ] 30. 增強測試覆蓋率
  - 為 normalization 套件撰寫額外的單元測試（邊界情況、錯誤處理、更多產品類型）
  - 為 parser 套件撰寫額外的單元測試（各種貼文格式、邊界情況）
  - 安裝並設定 Vitest 於 `apps/web/` 目錄（`pnpm add -D vitest @vitest/ui @testing-library/react @testing-library/jest-dom jsdom`）
  - 建立 `apps/web/vitest.config.ts` 配置檔案
  - 建立 API 端點的整合測試（使用 Vitest，測試 /api/latest、/api/stats、/api/trend、/api/models、/api/health、/api/scraper-status）
  - 建立前端元件的單元測試（使用 React Testing Library 和 Vitest，測試 FilterPanel、ListingsSection、ModelDetailClient、圖表元件）
  - 建立 Uiverse.io 元件的單元測試（測試所有按鈕、載入器、反饋元件）
  - 設定測試覆蓋率報告並達成 ≥80% 於核心模組（parser、normalization、API routes）
  - 在 `apps/web/package.json` 新增測試腳本（`"test": "vitest"`, `"test:ui": "vitest --ui"`, `"test:coverage": "vitest --coverage"`）
  - _需求：6.1, 6.2, 6.3, 8.5_
  - _優先級：中高 - 確保代碼穩定性和可維護性_

- [ ] 31. 優化無障礙功能
  - 審查所有元件確保符合 WCAG 2.1 AA 標準（使用 axe DevTools 或 Lighthouse 檢查）
  - 實作完整的鍵盤導航於所有互動元素（篩選器、按鈕、連結、圖表互動）
  - 新增適當的 ARIA 標籤和角色於自訂互動元件（特別是圖表和篩選器）
  - 新增 tabIndex 和 onKeyDown 處理器於自訂互動元件（確保 Enter 和 Space 鍵可觸發動作）
  - 測試色盲友善配色方案（使用 WebAIM Contrast Checker 驗證現有配色，確保對比度 ≥4.5:1）
  - 確保所有觸控目標大小 ≥44x44px（行動裝置，檢查按鈕、連結、篩選器控制項）
  - 使用螢幕閱讀器測試（macOS VoiceOver）並修正問題
  - 新增跳過導航連結（Skip to main content）和焦點管理（頁面切換時重置焦點）
  - 確保圖表元件具有適當的替代文字和資料表格版本（供螢幕閱讀器使用）
  - _需求：5.1, 5.2, 5.4, 5.5_
  - _優先級：中 - 提升用戶體驗，特別是輔助技術使用者_

- [ ] 32. 優化前端效能
  - 安裝並配置 Next.js bundle analyzer（`pnpm add -D @next/bundle-analyzer`）
  - 建立 `apps/web/next.config.analyze.mjs` 配置檔案啟用 bundle analyzer
  - 執行 bundle 分析（`ANALYZE=true pnpm build`）並識別大型依賴項
  - 實作程式碼分割和動態匯入（特別是圖表元件使用 `next/dynamic` 搭配 `ssr: false`）
  - 優化圖片載入（如有使用圖片，使用 Next.js Image 元件搭配適當的 sizes 和 priority）
  - 實作資源預載入和預連接（在 `layout.tsx` 新增 `<link rel="preconnect">` 給 Supabase API）
  - 優化最大內容繪製（LCP ≤2.5s，確保首屏內容優先載入，使用 Server Components）
  - 優化首次輸入延遲（FID）和累積版面配置位移（CLS，為骨架畫面和圖表容器設定固定高度）
  - 使用 Lighthouse 和 Web Vitals 測量並驗證效能指標（執行 `pnpm build && pnpm start`，使用 Chrome DevTools Lighthouse）
  - 檢查並優化 React.memo 使用（已部分實作於 ModelDetailClient，檢查其他大型列表元件）
  - 實作虛擬化滾動（如果列表效能不佳，考慮使用 `react-window` 或 `@tanstack/react-virtual`）
  - _需求：5.3, 8.5_
  - _優先級：中 - 改善用戶體驗和網站性能指標_

### 階段六：部署與文件

- [ ] 33. 準備生產部署
  - 設定 Vercel 專案並連接 GitHub repository（如尚未設定）
  - 配置 Vercel 環境變數（NEXT_PUBLIC_SUPABASE_URL、NEXT_PUBLIC_SUPABASE_ANON_KEY）
  - 確認 Supabase 生產資料庫已正確配置和遷移（執行 `supabase db push` 或在 Dashboard 執行所有 migrations）
  - 驗證 API 回應的 Cache-Control headers 正確設定（檢查 /api/latest、/api/stats、/api/trend 回應 headers）
  - 實作並測試 API 速率限制（使用 Vercel Edge Config 或 Upstash Redis，測試超過 60 req/min）
  - 在 Supabase Dashboard 確認 cron jobs 已設定（scrape-ptt 每 5 分鐘、calculate-stats 每 30 分鐘）
  - 更新 DEPLOYMENT.md 文件包含完整的部署檢查清單（環境變數、migrations、cron jobs、Edge Functions、Vercel 設定）
  - 建立回滾計畫文件（包含資料庫回滾步驟、Edge Function 版本回退、Vercel 部署回退）
  - 測試完整的資料收集和統計計算流程（手動觸發 Edge Functions，驗證資料流）
  - 配置 Vercel Analytics（可選，在 Vercel Dashboard 啟用）
  - 設定自訂網域（如有需要，在 Vercel Dashboard 配置）
  - _需求：3.2, 5.3, 8.3, 8.5_
  - _優先級：高 - 上線前必須完成_

- [ ] 34. 完善專案文件
  - 建立主要 README.md 包含：
    - 專案概述和目標
    - 功能特色列表（即時價格追蹤、市場統計、趨勢分析、公開 API）
    - 技術棧（Next.js 15、Supabase、Tailwind CSS、Recharts、TypeScript）
    - 快速開始指南（環境需求、安裝步驟、本地開發設定）
    - 專案結構說明（apps/、packages/、supabase/、scripts/）
    - 相關文件連結（API_DOCUMENTATION.md、DEPLOYMENT.md、CONTRIBUTING.md 等）
  - ✅ 建立 CONTRIBUTING.md 包含：
    - ✅ 開發環境設定步驟（Node.js、pnpm、Supabase CLI）
    - ✅ 程式碼風格指南（TypeScript、ESLint、Prettier 設定）
    - ✅ 測試要求（單元測試、整合測試、覆蓋率門檻）
    - ✅ Git 工作流程和分支策略
    - ✅ PR 提交流程和審查標準
    - ✅ 如何執行本地測試和 linting
    - ✅ UI 元件使用指南（Uiverse.io 整合）
  - 建立 TROUBLESHOOTING.md 包含：
    - 資料庫連接問題（Supabase 配置、環境變數）
    - Edge Function 部署問題（Deno 版本、依賴項、權限）
    - API 錯誤處理（常見錯誤碼、除錯步驟）
    - 前端建置問題（Next.js 配置、依賴項衝突）
    - 資料解析問題（parser 失敗、信心分數過低）
    - 效能問題（慢查詢、快取失效）
  - 驗證並更新 API_DOCUMENTATION.md（確保所有端點文件完整，包含 /api/health 和 /api/scraper-status）
  - 建立 ARCHITECTURE.md 包含：
    - 系統架構圖（使用 Mermaid）
    - 資料流說明（爬取 → 解析 → 儲存 → 統計 → API/UI）
    - 技術決策記錄（為何選擇 Supabase、Next.js、無伺服器架構）
    - 資料庫架構說明（表格關係、索引策略、物化檢視）
    - 安全性考量（RLS 政策、API 速率限制、資料隱私）
  - 新增 JSDoc 註解於關鍵函數：
    - API routes（`apps/web/src/app/api/*/route.ts`）
    - Query functions（`apps/web/src/lib/listingQueries.ts`、`statsQueries.ts`）
    - Parser 和 normalizer 核心函數（`packages/shared/parser/src/`、`packages/shared/normalization/src/`）
    - Edge Functions（`supabase/functions/*/index.ts`）
  - _需求：3.1, 3.2_
  - _優先級：中 - 完善文件，提升項目可維護性_

---

## 任務執行建議

**優先級順序說明：**
1. **階段一（任務 24-25）** - 數據質量是一切的基礎，必須優先處理
2. **階段二（任務 26-27）** - 用戶體驗改進，直接影響產品價值
3. **階段三（任務 28）** - 基礎設施維護，支持長期運營
4. **階段四（任務 29）** - UI 優化，提升視覺吸引力
5. **階段五（任務 30-32）** - 質量保證，確保穩定性和可訪問性
6. **階段六（任務 33-34）** - 部署和文件化，為上線做準備
