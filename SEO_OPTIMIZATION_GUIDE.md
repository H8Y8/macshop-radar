# MacShop Radar SEO 優化指南

## 現況快照

- `apps/web/src/app/layout.tsx:4` 僅設定 `title`、`description` 與 `themeColor`，缺少 `metadataBase`、`openGraph`、`twitter` 等完整站台中繼資料與 canonical/alternate 配置。
- `apps/web/src/app/models/[key]/page.tsx:63` 只回傳動態 `title`/`description`，對多容量、查詢參數未建立 canonical 或結構化資料，易產生重複內容。
- 專案尚未提供 `app/sitemap.ts`、`robots.ts` 或靜態 `robots.txt`，搜尋引擎無法取得完整路徑與爬取規則。
- 首頁與型號頁導覽使用 `<a>` 而非 `next/link`，缺乏預載與語意提示；Infinite scroll 列表沒有分頁連結或 `rel="next"`，爬蟲難以深入瀏覽。
- 目前未實作 JSON-LD（Product、AggregateOffer、Breadcrumb），也沒有預設 OG 圖與分享摘要。
- `dynamic = 'force-dynamic'` 全頁面即時渲染，若回應延遲將影響 Core Web Vitals 與收錄體驗。

## 高優先修正項目

- 在 `apps/web/src/app/layout.tsx` 擴充 Metadata：設定 `metadataBase`（指向正式網域）、`alternates.canonical`、`openGraph`（含 `type`、`locale`、`siteName`）、`twitter`、`robots`，並補上預設 OG 圖與 manifest。
- 建立 `apps/web/src/app/sitemap.ts`：自動列舉 `/`、`/models` 與各 `normalizedKey`（可重用 `fetchPopularModelsByModel`），設定 `lastModified`、`changeFrequency`、`priority`。
- 新增 `apps/web/src/app/robots.ts` 或靜態 `robots.txt`，允許主要內容路徑爬取、封鎖 API/內部工具路徑，並宣告 sitemap 位置。
- 於 `apps/web/src/app/models/[key]/page.tsx` 的 `generateMetadata` 補上動態 canonical（保留主要 `normalizedKey`）、`openGraph`、`twitter`、`alternates`，並輸出產品 JSON-LD（Product + AggregateOffer + BreadcrumbList）。
- 建置預產生 OG 圖的 API（可於 `app/api/og` 建立 Edge Function），呈現型號名稱、均價與樣本數提升分享點擊率。

## 技術與架構調整

- 為 `/models` 與 `/models/[key]` 實作 `generateStaticParams` + `revalidate`（例如 5–10 分鐘），採 ISR 兼顧最新資料與 SEO；即時需求可交由 API 層快取。
- Infinite scroll 區域保留 SSR 初始列表並提供「載入更多」按鈕或 `?page=` 參數供搜尋引擎存取；或在 `app/api/latest` 回傳 `Link` 標頭與 `rel="next"`。
- 導覽連結改用 `next/link`（涵蓋 `apps/web/src/components/home/HomePageClient.tsx:54` 與 `apps/web/src/components/models/ModelsPageClient.tsx:54`），保留既有樣式。
- 在 `next.config.mjs` 補上 `images.domains` 並導入 `next/image`，未來搭配 OG 圖或截圖時可獲得 lazy-loading 與最佳化。
- 將 `ThemeToggle`、圖表等 Client Component 設定 `loading="lazy"` 或採用動態 import，改善 LCP/INP。

## 內容與語意建議

- 強化首頁 Hero 文案，加入關鍵字變體（例如「PTT 二手行情」、「Apple 二手價格趨勢」），`HomePageClient` 各區塊使用 `<section aria-labelledby>` 增加語義。
- 型號列表卡片補充平均價、樣本數、更新時間等描述，並加入 `aria-label` 提升可存取性與語義。
- 新增內部連結：在首頁熱門型號、最新貼文清單中加入指向 `/models/[key]` 的文字連結，適度使用 `rel` 屬性強化網站內部網路。
- 建議新增 FAQ/指南頁（例如 `/guides/`），說明資料來源、統計方法與常見問題，並搭配 `HowTo` 或 `FAQPage` JSON-LD。

## 量測與維運

- 上線後以 Google Search Console 提交 sitemap，並持續追蹤覆蓋率、效能報表與結構化資料狀態。
- 除 `pnpm lint` 外，加入 Lighthouse CI 或 `@next/bundle-analyzer`，定期檢視 Core Web Vitals 與 bundle 體積。
- 規劃例行檢視：每季確認 `.kiro/specs/macshop-radar/` 需求、OG 圖樣式更新與熱門型號權重調整。
- 若新增環境變數（如 `NEXT_PUBLIC_SITE_URL`、`NEXT_PUBLIC_OG_ENDPOINT`），同步更新 `.env.example` 與 `DEPLOYMENT.md`。

## 下一步行動

1. 規劃 metadata／robots／sitemap 的實作細節並建立任務。
2. 設計 OG 圖模板與 JSON-LD 結構，安排開發與驗證時程。
3. 建立 Lighthouse 與 Search Console 監控流程，量化各項優化成效。
