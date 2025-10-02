# MacShop Radar — 產品總結（One‑Pager）

**定位**：聚焦 PTT《MacShop》版，彙整 Apple 產品（iPhone / iPad / Mac / Watch / AirPods）之**販售**與**徵求**貼文，提供「最新報價表」與「14 天市場價（中位數＋25/75 分位）」及走勢圖。

**核心價值**：

- 即時：每 5 分鐘抓新文、近 12 個月回填，首頁預設顯示近 72 小時的最新貼文。
- 準確：AI（Gemini）結構化解析，嚴格只收 **單一明確數字**價格；非 Mac 需 `overall_confidence ≥ 0.7` 才入統計，Mac 缺規格以 LLM 補全且需 `≥ 0.8` 才入統計。
- 可比：以**分組鍵**彙整（iPhone: 型號+容量；其他非 Mac：型號；Mac：型號+晶片+RAM+SSD+年份）。
- 好讀：列表直接顯示「參考市價 & 偏差%」，三段式顏色提示；型號頁有盒鬚圖與 7 日移動中位數 + 量能。

**MVP 頁面**：

- 首頁：分 **販售 / 徵求**兩區塊的「最新報價表」（近 72 小時；無限捲動至 200 筆），另有「熱門型號卡片」（近 14 天售方發文數 Top 6）。
- 型號詳情頁：14 天價格分佈 **盒鬚圖** + 歷史 **7 日移動中位數（售/徵求）+ 每日貼文數**。
- 貼文列表：極簡篩選（品類、型號、iPhone 容量、交易方式、時間窗 72h/7d/14d），排序僅「最新優先」。

**技術架構（Serverless）**：

- 爬取/任務：Supabase Edge Functions + Cron（每 5 分鐘；每輪向後翻 5 頁並遇舊文提早停），以 `fetch` + Cheerio。
- 後端：Supabase（Postgres），計算任務（14 天市價）每 30 分鐘重算；API 快取 10 分鐘。
- 前端：Next.js（Vercel）+ Tailwind + Recharts。
- AI：Google **Gemini**（JSON 輸出，`overall_confidence`），失敗重試 1 次；MVP 不限額。

**開放 API**：只讀 GET，CORS `*`，速率限制 60 req/min。

**資料策略**：

- 單表 `listings`（含解析信心、是否納入統計 `stats_included`）。首發價固定（後續編輯不覆蓋）。
- 儲存標題＋**內文純文字快照**；資料保留 **24 個月**（逾期刪原文快照，保留彙總統計）。
- 顏色：`color_raw` + `color_series` + `color_family`（黑/白/銀/灰/金/藍/綠/紫/紅/粉/鈦/其他）。
- 貼文狀態（已售/已徵得）**保留顯示與統計**。

---

## 設計決策清單（MVP 基線）

- **品類範圍**：iPhone / iPad / Mac / Watch / AirPods（C）。
- **統計口徑**：近 14 天 **中位數**＋顯示 25/75 分位（B）。
- **去極值**：不做（C）。
- **分組鍵**：
  - iPhone：`model + capacity`
  - iPad / Watch / AirPods：`model`
  - Mac：`model + chip + ram_gb + ssd_gb + year`
- **抓取**：每 5 分鐘；回填 12 個月；每輪最多回翻 5 頁（遇舊文即停）。
- **收錄貼文**：販售與徵求兩大類；其他類（心得/討論/拍賣/合購等）排除。
- **價格解析**：只收單一明確數字；區間/面議/多品項同帖 → 不入庫（但貼文可瀏覽）。
- **抽取來源**：標題＋內文同時抽，衝突以標題為準（C）。
- **AI 模型**：雲端大模型 Zero‑shot（Google **Gemini**）。
- **信心門檻**：
  - 非 Mac：`overall_confidence ≥ 0.7` 才入統計。
  - Mac 缺規格 → 由 LLM 補全且 `≥ 0.8` 才入統計；否則僅入庫瀏覽。
- **資料庫**：單表 `listings` + 可延展欄位；去重鍵 `post_url`；**首發價固定**；同賣家重複貼 **不合併**。
- **地區**：不存。
- **交易方式**：`face_to_face` / `shipping` / `both`。
- **顏色**：`raw + series + family` 正規化。
- **已售/已徵得**：全部保留（列表+統計）。
- **首頁最新報價表**：時間窗 72h；每區塊無限捲動至 200 筆，之後「載入更多」。
- **偏差％標示**：三段式（≤−5% 綠；−5%\~+5% 灰；≥+5% 紅）。
- **熱門卡片**：近 14 天「售方」發文數 Top 6；顯示售方 14 天中位數＋7 日變化%。
- **圖表**：
  - 分佈：盒鬚圖（14 天）。
  - 走勢：7 日移動中位數（售/徵求）＋每日貼文數柱狀；期間 90/180/365 天切換。
- **計算與快取**：14 天統計每 30 分鐘重算；API 快取 10 分鐘。
- **API**：公開只讀；速率 60 req/min；CORS `*`；僅 GET。
- **資料保留**：24 個月保留原文快照；逾期刪快照保留彙總。
- **命名**：**MacShop Radar**（英文主名）。

---

# BRD（Business Requirements Document）

## 1. 背景與目標

PTT《MacShop》版是台灣二手/全新品 Apple 交易的重要社群。買賣雙方散落於貼文，不易得知「當前合理價格」。**MacShop Radar** 旨在提供公開且透明的「最新報價」與「市場價趨勢」，降低資訊不對稱，提升交易效率。

**主要目標**：

1. 用戶能在 10 秒內找到指定型號（iPhone/iPad/Mac/Watch/AirPods）的**最新報價**。
2. 提供**近 14 天市場價**（中位數＋25/75 分位）與**歷史走勢**作為決策依據。
3. 保持**高新鮮度**（抓文 5 分鐘一輪、首頁 72 小時視窗）。
4. 以公開 API 支援二次開發與引用。

## 2. 目標使用者與場景

- **買家**：想確認目前合理價、是否划算，並快速瀏覽最新出現的好價格。
- **賣家**：刊登前了解市場行情，訂出有競爭力的開價。
- **研究者/媒體**：引用公開 API 製作行情報導或長期趨勢分析。

**關鍵情境**：

- 買家搜尋「iPhone 14 Pro 256GB」→ 看到近 72 小時最新售價、14 天市價、偏差％與分佈 → 點進貼文。
- 賣家準備賣 MacBook Pro（M2/16/512/2023）→ 查看 14 天中位數與 7 日變化%，決定開價。

## 3. 成功指標（KPI）

- **資料新鮮度**：新貼文入庫時間 ≤ 2 分鐘 P95。
- **解析準確度**：可進統計的樣本占比 ≥ 70%（iPhone）；Mac 可進統計樣本占比 ≥ 50%。
- **訪問體驗**：首頁 Largest Contentful Paint（LCP） ≤ 2.5s；API P95 延遲 ≤ 600ms。
- **活躍度**：日活 ≥ 500；API 日請求 ≥ 3k；回訪率 ≥ 30%。

## 4. 範圍與非目標

**In Scope**：

- PTT《MacShop》貼文抓取、解析、統計、前端展示與公開只讀 API。
- 型號分類、顏色正規化、交易方式枚舉、售出/徵得狀態辨識。

**Out of Scope（MVP）**：

- 使用者登入、追蹤、通知；
- 管理後台；
- 其他論壇/平台的資料；
- 價格防呆與極值過濾（你已選擇不做）。

## 5. 風險與依賴

- **站方變動**：PTT 頁面結構或防抓機制改變。
- **AI 成本與穩定性**：Gemini API 回應延遲/限額；已規劃失敗重試與降級路徑（規則解析）。
- **法律與合規**：需遵守資料使用與版權規範；僅儲存必要資料與連結，並尊重移除請求。

---

# PRD（Product Requirements Document）

## 1. 系統架構

- **資料流**：
  1. Cron 觸發 Edge Function → 抓取 MacShop 最新列表，向後翻 5 頁；若遇到 `post_url` 已存在且貼文時間早於最後入庫時間，提前停止。
  2. 解析：以 Cheerio 萃取標題/內文 → 呼叫 Gemini 產出 JSON（含 `overall_confidence`） → 正規化欄位（型號、容量、顏色、交易方式、意圖 sale/wanted、售出/徵得狀態）。
  3. 資料庫寫入：`listings` 單表；若同 `post_url` 存在則忽略（首發價固定）。
  4. 統計：每 30 分鐘批次計算 14 天中位數與 25/75 分位；另計算 7 日移動中位數 + 每日貼文數。
  5. API：提供只讀端點；邏輯快取 10 分鐘；CDN/Browser Cache 亦可設定短 TTL。

## 2. 資料模型（Postgres）

\*\*Table: \*\*``

- `id` (uuid, pk)
- `post_url` (text, unique)
- `post_intent` (enum: `sale` | `wanted`)
- `category` (enum: `iphone` | `ipad` | `mac` | `watch` | `airpods`)
- `model` (text) — 官方全名顯示
- `capacity` (int, nullable) — GB；非 iPhone 可 NULL
- `color_raw` (text, nullable)
- `color_series` (text, nullable)
- `color_family` (enum: `black`|`white`|`silver`|`gray`|`gold`|`blue`|`green`|`purple`|`red`|`pink`|`titanium`|`other`, nullable)
- `price_twd` (int)
- `trade_type` (enum: `face_to_face`|`shipping`|`both`, nullable)
- `post_time` (timestamptz)
- `seller_id` (text, nullable)
- `sold_or_acquired` (bool, default false) — 已售/已徵得之標記
- **Mac 專屬**（非 Mac 可 NULL）：`chip` (text), `ram_gb` (int), `ssd_gb` (int), `year` (int)
- `normalized_key` (text) — 依分組鍵組合而成
- `stats_included` (bool, default true)
- `overall_confidence` (float)
- `raw_title` (text)
- `raw_content` (text)
- `created_at` (timestamptz, default now())

**Index 建議**：

- `btree(category, model, capacity, post_intent, post_time)`
- `btree(normalized_key, post_intent, post_time)`
- `btree(post_time)`

**Materialized Views / Summary Tables**（可視需要）：

- `rolling_14d_stats(normalized_key, post_intent, median, p25, p75, sample_size, updated_at)`
- `daily_median(normalized_key, post_intent, day, median, sample_size)`
- `daily_volume(normalized_key, post_intent, day, count)`

**normalized\_key 規則**：

- iPhone：`iphone::{model}::{capacity}`
- iPad/Watch/AirPods：`{cat}::{model}`
- Mac：`mac::{model}::{chip}::{ram_gb}::{ssd_gb}::{year}`

## 3. 擷取與解析規則

- **收錄條件**：標題或內文包含典型前綴（如「[販售] / [售] / [賣] / [徵求] / [收]」）；其他類別排除。
- **價格**：必須是**單一阿拉伯數字**（支援 `$ / 元 / 萬 / k/K` 與中文數字換算）。區間價、面議、同貼多品項 → 不入庫（但可保留 `raw_*` 供瀏覽）。
- **顏色**：`raw` → 映射 `series` → 映射至 `family`。
- **交易方式**：字典歸一（面交/郵寄/皆可）。
- **售出/徵得**：標題/內文關鍵字偵測（如「已售」「售出」「徵得」「完成」）。
- **AI 門檻**：
  - 非 Mac：`overall_confidence ≥ 0.7` → `stats_included=true`；否則 `false`。
  - Mac 缺 `chip/ram/ssd/year`：由 LLM 嘗試補全；若 `overall_confidence ≥ 0.8` → 入統計，否則 `stats_included=false`。
- **去重**：以 `post_url` 唯一；同賣家重複貼文 **不合併**。
- **版本**：採「首發價固定」，後續編輯不覆蓋價格。

## 4. 統計與圖表

- **14 天市價**：於每分組鍵、每意圖（sale/wanted）計算 **中位數 + p25/p75**；每 30 分鐘重算。
- **偏差％**：
  - **販售**：`(售價 − 售方14天中位) / 售方14天中位`。
  - **徵求**：`(徵求價 − 徵求14天中位) / 徵求14天中位`（你選 B）。
  - 顏色門檻：≤ −5%（綠） / −5%\~+5%（灰） / ≥ +5%（紅）。
- **型號詳情頁**：
  - 分佈：盒鬚圖（來源：近 14 天個別樣本）。
  - 走勢：7 日移動中位數（售/徵求各一條）＋每日貼文數柱狀（同圖下方）；可切 90/180/365 天。

## 5. 前端規格（UI/UX）

- **首頁**：
  - Tabs：`販售 | 徵求`。
  - 最新報價表（近 72h）：欄位 `型號｜容量（iPhone）｜顏色｜開價｜參考市價(14d)｜偏差%｜交易方式｜時間｜連結`；支援無限捲動到 200 筆後顯示「載入更多」。
  - 熱門型號卡片：近 14 天**售方**發文數 Top 6；卡片顯示 14 天中位數＋7 日變化%。
- **型號詳情頁**：
  - 上：盒鬚圖（14 天、售/徵求切換）。
  - 下：7 日移動中位數（兩條線）＋每日貼文數柱狀；期間切換 90/180/365。
- **貼文列表頁**：
  - 篩選：品類、型號、（iPhone）容量、交易方式、時間窗（72h/7d/14d）。
  - 排序：最新優先。
  - 每列同首頁欄位，偏差％以三段式著色。
- **RWD**：手機優先；表格在小螢幕改為卡片式；色盲友善配色（綠/灰/紅保持明度差）。

## 6. 公開 API（只讀 GET）

- `GET /api/latest?intent=sale|wanted&w=72h&category=iphone&model=...&capacity=...&trade=face_to_face|shipping|both&limit=50&cursor=...`
  - 回傳最新樣本（含 `stats_reference` 與 `deviation_pct`）。
- `GET /api/stats?normalized_key=...&intent=sale|wanted`
  - 回傳 14 天 `median/p25/p75/sample_size/updated_at`。
- `GET /api/trend?normalized_key=...&intent=sale|wanted&range=90d|180d|365d`
  - 回傳 7 日移動中位數序列 + 每日貼文數。
- `GET /api/models`
  - 回傳受控清單＋自動門檻核可規則（K=5, 14d），與目前候選名單（自動通過者已併入清單）。

**速率限制**：60 req/min/IP；**CORS**：`*`；**方法**：僅 GET。

**範例回應（/api/stats）**：

```json
{
  "normalized_key": "iphone::iPhone 15 Pro::256",
  "intent": "sale",
  "window": "14d",
  "median": 28900,
  "p25": 27800,
  "p75": 29900,
  "sample_size": 134,
  "updated_at": "2025-10-02T10:00:00Z"
}
```

## 7. 任務與營運

- **排程**：抓文 cron `*/5 * * * *`；統計 cron `*/30 * * * *`。
- **監控**：log 解析成功率、`stats_included` 比例、API 延遲與錯誤率。
- **備援**：LLM 失敗 → 回落至規則解析（僅能入庫、`stats_included=false`）。
- **資料保留**：24 個月快照；逾期清理 job 每日執行。

## 8. 測試與驗收

- **單元測試**：
  - 價格解析（單位/中文數字/千位/k/萬）；
  - 顏色映射（raw → series → family）。
- **整合測試**：
  - 解析一批實際貼文 HTML，驗證 `overall_confidence` 與 `stats_included` 決策；
  - 正確生成 `normalized_key`；
  - Mac 缺規格補全之門檻分流（≥0.8 入統計）。
- **E2E**：
  - 新貼文→入庫→首頁顯示時延 < 2 分鐘；
  - 圖表數據與 API 統計一致；
  - 無限捲動至 200 筆後載入更多正常。
- **驗收標準**：
  - 指定 5 個熱門 iPhone 型號的 14 天統計在 3 次重算內穩定（波動 < 3%）；
  - API P95 延遲 ≤ 600ms；
  - 解析可進統計樣本占比達成 BRD 目標。

## 9. 後續路線圖（非 MVP）

- 後台「候選型號」審核與數據校正；
- 價格通知（跌破門檻/低於市價 X%）；
- 地區行情（若未來想加地區）；
- 進階圖表（容量/規格層級比較頁）；
- 多來源擴充（其他論壇/社群/電商）。

---

**附註**：實作時請留意 PTT 的使用規範與公平使用，尊重移除請求；本服務僅彙整公開資訊並提供連結回原文。

