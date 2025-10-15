# MacShop Radar UI/UX 設計審查報告

**審查日期**: 2025-10-13
**審查範圍**: Next.js 15 首頁應用程式
**審查者**: UI Designer Agent

---

## 執行摘要

MacShop Radar 的設計呈現出**專業、現代化的暗色系介面**，整體架構清晰，資訊層級分明。設計展現出對開發效率的考量，使用 Tailwind CSS 實作簡潔且可維護的介面。然而，在使用者體驗流暢度、視覺衝擊力和品牌差異化方面仍有顯著的提升空間。

**設計成熟度評分**: 7.5/10

---

## 1. 整體設計評估

### 1.1 設計風格

**符合簡約現代標準 ✓**

- **暗色系基調**: slate-950 背景搭配漸層和半透明層次，營造專業科技感
- **圓角系統一致**: 使用 rounded-3xl (24px) 和 rounded-2xl (16px) 創造友善的視覺氛圍
- **玻璃擬態效果**: backdrop-blur 和半透明邊框 (border-white/5) 呈現現代感
- **最小化裝飾**: 避免過度設計，專注於內容呈現

**觀察到的優點**:
- 暗色介面適合長時間使用，減少眼睛疲勞
- 設計語言與 Apple 生態系產品的現代感相呼應
- 組件層次清晰，視覺噪音低

**改進空間**:
- 品牌識別較弱，缺乏獨特視覺記憶點
- 色彩使用偏保守，缺少視覺衝擊力和社交分享的吸引力
- Hero 區塊的視覺表現力不足，未能快速傳遞核心價值

### 1.2 品牌識別一致性

**品牌色系統**:
```css
brand: {
  300: #aab7f7  // 主要使用於文字和重點標示
  400: #7f92f1  // 連結和互動元素
  500: #556de9  // 品牌主色（較少使用）
}
```

**一致性評估**: 🟡 中等

**強項**:
- 品牌色藍紫色調符合科技產品定位
- 在整個介面中使用一致的間距系統 (p-4, gap-3/4/8)
- 字重系統清晰 (font-medium, font-semibold)

**問題**:
1. **品牌色使用不足**: 主要使用 slate 灰階，品牌色僅出現在小範圍 (標籤、連結)
2. **Logo 過於簡化**: 白色圓角方塊的 "MR" 文字標誌缺乏記憶點，未能建立視覺識別
3. **視覺層級過於平坦**: 缺少漸層、陰影或微妙的視覺變化來創造深度

### 1.3 視覺層級

**資訊架構評分**: 8/10

**清晰的層級結構**:
```
Header (固定頂部)
  └─ Logo + 導航

Hero Section
  ├─ 主標題 + 描述
  └─ 統計數據卡片 (3欄)

熱門型號觀測
  └─ 卡片網格 (3欄)

篩選面板
  └─ 5個下拉選單 + 標籤列

貼文列表
  ├─ 桌面: 資料表格
  └─ 手機: 卡片清單
```

**優點**:
- 從上到下的資訊流動自然
- 使用適當的標題層級 (h1: text-3xl, h2: text-xl)
- 空間分隔清晰 (gap-8 between sections)

**待改進**:
- Hero 區塊與其他區塊視覺差異不夠明顯
- 熱門型號卡片的視覺吸引力不足，未能引導注意力
- 統計數據的呈現方式過於技術性，缺少情感連結

---

## 2. 可用性評估

### 2.1 資訊架構

**結構合理性**: ✓ 良好

**首頁架構分析**:
- ✓ 符合 F-pattern 視覺掃描習慣
- ✓ 重要資訊前置 (統計數據 → 熱門型號 → 完整列表)
- ✓ 篩選功能位置適當 (在列表上方)
- ⚠️ 缺少視覺焦點和快速導航機制

**發現的問題**:
1. **過長的垂直滾動**: 無限滾動列表可能讓使用者迷失位置
2. **缺少返回頂部按鈕**: 在長列表中導航困難
3. **搜尋功能不明顯**: 型號關鍵字輸入框埋沒在5個篩選器中

### 2.2 導航直觀性

**導航評分**: 6/10

**Header 導航**:
```tsx
<nav className="flex gap-2 text-sm">
  <a href="#home">首頁</a>        // 當前頁面
  <a href="#models">型號詳情</a>   // 未實作
</nav>
```

**問題**:
1. **錨點連結無效**: 使用 `#home` 和 `#models` 但頁面沒有對應的 ID
2. **未實作的連結**: "型號詳情" 導向錨點而非實際頁面
3. **導航範圍有限**: 僅有2個選項，未規劃完整的網站架構
4. **缺少當前頁面指示**: 無法清楚知道自己在哪裡

**建議導航結構**:
```
首頁 | 價格追蹤 | 型號比較 | 市場趨勢 | API 文檔
```

### 2.3 5秒理解測試

**使用者能否在5秒內理解網站功能？** 🟡 部分可以

**即時可見的資訊**:
1. ✓ 網站名稱和副標題明確: "PTT MacShop 行情雷達"
2. ✓ 主標題清楚說明價值: "掌握 Apple 產品最新行情走勢"
3. ⚠️ 但功能說明過於技術性: "整合 Supabase 中的已解析貼文..."

**困惑點**:
- "低保真線框" 出現在 Header 中，應該移除或改為產品狀態 (Beta)
- 統計數據的意義需要使用者理解才能領會價值
- 缺少清晰的行動呼籲 (CTA) 引導使用者下一步動作

**改進方向**:
```tsx
// 當前
<p className="text-xs text-slate-400">PTT MacShop 行情雷達 · 低保真線框</p>

// 建議
<p className="text-xs text-slate-400">即時追蹤 · 智能分析 · Beta</p>
```

### 2.4 關鍵操作易用性

**核心操作路徑評估**:

| 操作 | 可用性 | 評分 |
|------|--------|------|
| 查看最新貼文 | 即時可見 | 9/10 |
| 篩選特定產品 | 需要操作5個下拉選單 | 6/10 |
| 切換販售/徵求 | 按鈕明顯且有視覺回饋 | 9/10 |
| 查看熱門型號 | 卡片可點擊但視覺提示不足 | 7/10 |
| 載入更多資料 | 自動無限滾動 | 8/10 |

**互動元素評估**:

**優點**:
- ✓ Hover 狀態清晰 (hover:bg-slate-900/80)
- ✓ 按鈕有適當的視覺回饋
- ✓ 載入狀態有骨架屏 (skeleton loading)

**問題**:
1. **熱門型號卡片**: cursor-pointer 但缺少 hover 時的視覺變化強化
2. **篩選器**: 5個下拉選單並列，在小螢幕上可能擁擠
3. **無操作回饋**: 篩選時缺少 toast 或提示告知操作成功

---

## 3. 響應式設計評估

### 3.1 桌面版 (≥768px)

**佈局**: ✓ 良好

- 使用 max-w-6xl 限制最大寬度，避免過寬
- 3欄網格佈局適合桌面螢幕 (熱門型號)
- 表格形式呈現列表資料，資訊密度高

**優點**:
- 充分利用螢幕空間
- 表格欄位排列合理 (型號 → 容量 → 價格 → 中位數 → 偏差 → 交易方式 → 時間)
- Header 固定 (sticky top-0) 提供持續的導航

### 3.2 手機版 (<768px)

**佈局**: 🟡 尚可

**適配策略**:
- 隱藏表格，使用卡片佈局
- 篩選器堆疊為單欄
- 統計卡片維持3欄但縮小

**問題**:

1. **統計卡片過於擁擠**:
```tsx
<dl className="grid grid-cols-3 gap-4 text-center text-sm text-slate-300">
```
手機上3欄會讓每個卡片寬度不足，文字可能被擠壓

**建議**:
```tsx
// 改為響應式佈局
<dl className="grid grid-cols-1 sm:grid-cols-3 gap-4">
```

2. **篩選器堆疊**:
5個下拉選單垂直堆疊會讓頁面很長，使用者需要多次滾動才能開始看到內容

**建議**: 改為折疊式面板或底部抽屜

3. **無拇指區優化**:
沒有考慮手機螢幕底部的拇指可達區域，重要操作都在頂部

### 3.3 可讀性

**字體大小評估**:

| 元素 | 桌面 | 手機 | 評價 |
|------|------|------|------|
| 主標題 | 3xl (30px) | 3xl | ✓ 良好 |
| 段落文字 | sm (14px) | sm | ⚠️ 偏小 |
| 表格內容 | sm (14px) | N/A (改為卡片) | ✓ 適當 |
| 卡片標題 | base (16px) | base | ✓ 良好 |
| 統計數字 | 2xl (24px) | 2xl | ✓ 良好 |

**對比度**:
- ✓ 主要文字 (white/slate-100) 對深色背景對比度充足
- ✓ 次要文字 (slate-400) 仍保持可讀性
- ⚠️ 某些細節文字 (slate-500, text-[11px]) 在手機上可能難以閱讀

---

## 4. 具體改進建議

### 優先級 1: 高影響 (建議立即改進)

#### 1.1 強化品牌視覺識別

**問題**: Logo 過於簡化，品牌色使用不足，缺乏視覺記憶點

**影響**: 使用者難以記住網站，降低品牌識別度和回訪率

**改善方向**:

1. **重新設計 Logo**:
```tsx
// 當前: 純白色方塊 + 文字
<div className="grid h-10 w-10 place-items-center rounded-3xl bg-white text-sm font-semibold text-slate-900 shadow">
  MR
</div>

// 建議: 使用品牌色漸層 + 圖形元素
<div className="relative h-10 w-10 rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 p-0.5 shadow-lg shadow-brand-500/20">
  <div className="h-full w-full rounded-[14px] bg-slate-950 flex items-center justify-center">
    <svg>...</svg> {/* 雷達圖形或 Apple 相關元素 */}
  </div>
</div>
```

2. **Hero 區塊品牌強化**:
```tsx
// 增加視覺衝擊力
<section className="relative overflow-hidden rounded-3xl border border-brand-500/20 bg-gradient-to-br from-brand-950/40 via-slate-900 to-slate-950 p-8">
  {/* 背景裝飾 */}
  <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,_var(--tw-gradient-stops))] from-brand-500/10 via-transparent to-transparent" />

  {/* 內容保持清晰可讀 */}
  <div className="relative z-10">...</div>
</section>
```

3. **增加品牌色使用頻率**:
- 重要的數據標籤使用品牌色背景
- 熱門型號卡片的 hover 狀態加入品牌色光暈
- 主要按鈕使用品牌色而非純白色

#### 1.2 改善 Hero 區塊衝擊力

**問題**: 首屏缺乏視覺焦點，未能快速傳遞價值主張

**影響**: 使用者無法在3秒內被吸引，跳出率可能偏高

**改善方向**:

1. **更大膽的標題**:
```tsx
// 當前
<h1 className="text-3xl font-semibold leading-tight">
  掌握 Apple 產品最新行情走勢
</h1>

// 建議
<h1 className="text-4xl md:text-5xl font-bold leading-tight tracking-tight">
  <span className="bg-gradient-to-r from-white via-brand-200 to-brand-300 bg-clip-text text-transparent">
    即時掌握
  </span>
  <br />
  Apple 二手市場脈動
</h1>
```

2. **動態統計數字**:
- 添加數字滾動動畫 (CountUp effect)
- 增加小型圖表或趨勢指示器
- 使用更大的字體和對比色

3. **視覺層次優化**:
```tsx
// 將統計卡片改為浮動效果
<dl className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-center">
  <div className="group rounded-2xl border border-white/10 bg-gradient-to-br from-slate-900 to-slate-950 p-6 shadow-xl hover:shadow-2xl hover:shadow-brand-500/10 transition-all duration-300 hover:-translate-y-1">
    {/* ... */}
  </div>
</dl>
```

#### 1.3 優化手機版篩選器

**問題**: 5個下拉選單堆疊占用過多垂直空間

**影響**: 手機使用者需要多次滾動才能看到內容，操作體驗差

**改善方向**:

1. **折疊式設計**:
```tsx
<details className="rounded-3xl border border-white/5 bg-slate-900/40">
  <summary className="p-4 cursor-pointer flex items-center justify-between">
    <div>
      <h2 className="text-sm font-medium text-slate-300">篩選條件</h2>
      {hasActiveFilters && (
        <p className="text-xs text-slate-500 mt-1">
          已套用 {activeFiltersCount} 個篩選
        </p>
      )}
    </div>
    <ChevronDownIcon className="w-5 h-5 text-slate-400" />
  </summary>
  <div className="p-4 pt-0 space-y-3">
    {/* 篩選器內容 */}
  </div>
</details>
```

2. **底部抽屜 (更佳方案)**:
- 使用浮動按鈕觸發篩選器
- 抽屜從底部滑出，利用拇指可達區域
- 支援手勢下滑關閉

3. **智能預設**:
- 只顯示最常用的2個篩選器 (類別 + 型號搜尋)
- 其他篩選器放在 "更多篩選" 選項中

### 優先級 2: 中影響 (建議於下個迭代改進)

#### 2.1 增強互動回饋

**問題**: 使用者操作後缺少明確的視覺或文字回饋

**改善方向**:

1. **Toast 通知系統**:
```tsx
// 篩選變更時
<Toast>
  已套用篩選: iPhone 256GB
  <button>復原</button>
</Toast>

// 載入更多時
<Toast variant="info">
  載入中... 已載入 45 筆資料
</Toast>
```

2. **Loading 狀態優化**:
- 為骨架屏添加閃爍動畫
- 顯示載入進度百分比
- 預估剩餘資料數量

3. **空狀態改善**:
```tsx
// 當前: 簡單文字
<p className="text-slate-400">目前沒有符合條件的貼文</p>

// 建議: 添加插圖和建議
<div className="py-12 text-center space-y-4">
  <div className="inline-block p-4 rounded-full bg-slate-800/50">
    <SearchIcon className="w-8 h-8 text-slate-500" />
  </div>
  <div>
    <p className="text-lg font-medium text-slate-300">找不到符合的貼文</p>
    <p className="text-sm text-slate-500 mt-2">
      試試調整篩選條件或擴大時間範圍
    </p>
  </div>
  <button onClick={handleReset} className="text-brand-400">
    清除所有篩選
  </button>
</div>
```

#### 2.2 改善熱門型號區塊

**問題**: 卡片視覺吸引力不足，未能有效引導點擊

**改善方向**:

1. **視覺層次強化**:
```tsx
<a className="group relative block rounded-3xl border border-white/5 bg-slate-900/60 p-5 transition-all duration-300 hover:border-brand-500/40 hover:bg-slate-900/80 hover:shadow-xl hover:shadow-brand-500/10 hover:-translate-y-1">
  {/* 背景裝飾 */}
  <div className="absolute inset-0 rounded-3xl bg-gradient-to-br from-brand-500/0 to-brand-500/5 opacity-0 group-hover:opacity-100 transition-opacity" />

  {/* 內容 */}
  <div className="relative z-10">
    <div className="flex items-start justify-between mb-3">
      <h3 className="text-lg font-semibold text-white group-hover:text-brand-100 transition-colors">
        {item.displayName}
      </h3>
      <TrendingUpIcon className="w-5 h-5 text-brand-400 opacity-0 group-hover:opacity-100 transition-opacity" />
    </div>
    {/* ... */}
  </div>
</a>
```

2. **添加微型圖表**:
- 在卡片中顯示7天價格趨勢小折線圖
- 使用 Recharts 的 Sparkline 組件
- 視覺化比文字數字更直觀

3. **卡片排序邏輯視覺化**:
- 第一個卡片加上 "最熱門" 徽章
- 價格上漲最多的加上 "飆漲中" 標籤
- 樣本量最大的標示 "資料最齊全"

#### 2.3 導航系統完善

**問題**: 導航選項有限，錨點連結無效

**改善方向**:

1. **修復錨點連結**:
```tsx
// 在對應的 section 添加 id
<section id="trending" aria-labelledby="trending-heading">
  <h2 id="trending-heading">熱門型號觀測</h2>
</section>

<section id="listings" aria-labelledby="latest-heading">
  <h2 id="latest-heading">最新貼文列表</h2>
</section>

// 更新導航連結
<nav>
  <a href="#trending">熱門型號</a>
  <a href="#listings">貼文列表</a>
  <a href="/api">API 文檔</a>
</nav>
```

2. **添加返回頂部按鈕**:
```tsx
// 當滾動超過一個螢幕高度時顯示
{showBackToTop && (
  <button
    onClick={scrollToTop}
    className="fixed bottom-6 right-6 z-30 p-3 rounded-full bg-brand-500 text-white shadow-lg shadow-brand-500/30 hover:bg-brand-600 transition-all hover:scale-110"
    aria-label="返回頂部"
  >
    <ArrowUpIcon className="w-5 h-5" />
  </button>
)}
```

3. **側邊導航 (桌面版)**:
- 在左側或右側添加固定的快速導航
- 顯示當前所在區塊
- 點擊平滑滾動到對應區塊

### 優先級 3: 低影響 (可選改進)

#### 3.1 微互動增強

**建議添加的細節**:

1. **Hover 微動畫**:
```tsx
// 熱門型號卡片數字
<p className="text-2xl font-semibold text-white transition-all group-hover:scale-110 group-hover:text-brand-300">
  {formatCurrency(item.median)}
</p>
```

2. **數據更新動畫**:
- 當篩選條件變更時，新資料淡入 (fade-in)
- 統計數字變化時的滾動動畫

3. **焦點狀態優化**:
- 為所有互動元素添加清晰的 focus-visible 狀態
- 改善鍵盤導航體驗

#### 3.2 深色模式優化

**當前狀態**: 僅支援深色模式

**建議**:
- 雖然深色模式適合此應用，但可考慮添加淺色模式
- 如不實作淺色模式，至少提供 "更亮" 和 "更暗" 兩種深色變體
- 添加自動跟隨系統的選項

#### 3.3 輔助功能 (A11y)

**當前狀態評估**:
- ✓ 使用語意化 HTML (section, header, nav, table)
- ✓ 部分 aria-label 和 aria-labelledby
- ⚠️ 缺少 skip navigation link
- ⚠️ 顏色對比度在某些細節文字上不足

**建議**:
1. 添加 skip to content 連結
2. 確保所有互動元素都有鍵盤訪問
3. 為圖表和數據視覺化提供文字替代
4. 測試螢幕閱讀器相容性

---

## 5. 設計優點總結

### 5.1 做得好的地方

1. **一致的設計系統**
   - 統一的圓角尺寸 (16px/24px)
   - 清晰的間距系統 (4/8/16/24/32px)
   - 字重層級分明 (medium/semibold/bold)

2. **優秀的資料呈現**
   - 表格設計清晰，資訊密度適中
   - 偏差指標使用顏色編碼 (綠色便宜/紅色偏高)
   - 手機版改用卡片佈局，適配小螢幕

3. **無限滾動實作完善**
   - Intersection Observer 實現流暢載入
   - 骨架屏提供良好的載入體驗
   - 錯誤處理和重試機制完整

4. **篩選功能強大**
   - 5維度篩選覆蓋主要需求
   - 即時更新 URL 參數，支援分享
   - 標籤顯示當前篩選條件

5. **響應式基礎紮實**
   - 桌面和手機版使用不同佈局策略
   - Tailwind 的響應式斷點運用適當
   - 內容在不同螢幕尺寸都保持可讀

6. **專業的開發實踐**
   - TypeScript 型別安全
   - 元件化良好，可重用性高
   - 遵循 Next.js 15 最佳實踐 (App Router, Server Components)

---

## 6. 設計方向建議

### 6.1 短期目標 (1-2週)

1. **品牌視覺強化**
   - 重新設計 Logo
   - Hero 區塊增加視覺衝擊力
   - 統一品牌色使用

2. **手機體驗優化**
   - 篩選器改為折疊或抽屜設計
   - 統計卡片改為響應式佈局
   - 添加返回頂部按鈕

3. **互動回饋完善**
   - 實作 Toast 通知
   - 改善空狀態設計
   - 強化載入狀態

### 6.2 中期目標 (1個月)

1. **功能視覺增強**
   - 熱門型號卡片添加趨勢圖
   - 價格比較視覺化
   - 增加圖表和數據視覺化

2. **導航體驗提升**
   - 完善 Header 導航
   - 添加快速跳轉功能
   - 實作側邊導航 (桌面版)

3. **個人化功能**
   - 收藏功能
   - 價格提醒設定
   - 自訂追蹤清單

### 6.3 長期願景 (3個月+)

1. **進階數據呈現**
   - 互動式圖表儀表板
   - 產品比較工具
   - 市場趨勢預測

2. **社群功能**
   - 使用者評論和評分
   - 交易經驗分享
   - 社交分享優化

3. **品牌建立**
   - 獨特的視覺識別系統
   - 動畫品牌故事
   - 社交媒體視覺一致性

---

## 7. 競品參考

### 7.1 可參考的設計案例

1. **CoinMarketCap** (加密貨幣追蹤)
   - 優秀的數據表格設計
   - 清晰的價格變化視覺化
   - 強大的篩選和排序功能

2. **Product Hunt** (產品發現)
   - 卡片式產品展示
   - 簡潔的投票機制
   - 優秀的社群互動設計

3. **Linear** (專案管理)
   - 極簡的暗色介面
   - 流暢的動畫和過渡
   - 專業的品牌視覺

4. **Vercel Dashboard** (開發者工具)
   - 清晰的資訊架構
   - 優雅的數據呈現
   - 現代化的設計語言

### 7.2 避免的設計陷阱

1. **過度設計**: 不要為了炫技而添加不必要的動畫或效果
2. **忽視性能**: 確保所有視覺增強不影響載入速度
3. **平台不一致**: 避免混用 iOS 和 Material Design 的設計語言
4. **可讀性犧牲**: 美觀不應該以犧牲內容可讀性為代價

---

## 8. 總結與行動計劃

### 8.1 立即行動項目 (本週)

- [ ] 重新設計 Logo，加入品牌識別元素
- [ ] Hero 區塊視覺升級 (漸層、更大標題)
- [ ] 手機版統計卡片改為響應式 (1欄 → 3欄)
- [ ] 修復導航錨點連結
- [ ] 添加返回頂部按鈕

### 8.2 下週行動項目

- [ ] 實作 Toast 通知系統
- [ ] 改善空狀態和錯誤狀態設計
- [ ] 手機版篩選器改為折疊設計
- [ ] 熱門型號卡片視覺強化

### 8.3 持續優化

- [ ] 收集使用者回饋
- [ ] A/B 測試不同設計方案
- [ ] 監控跳出率和互動率
- [ ] 定期進行可用性測試

---

## 9. 附錄：設計規範建議

### 9.1 色彩系統優化

```typescript
// 建議的擴展色彩系統
const colors = {
  brand: {
    // 保持現有的品牌色
    ...existingBrand,
    // 添加成功/警告/錯誤的語意色
    success: '#10B981',    // 綠色 - 價格便宜
    warning: '#F59E0B',    // 琥珀色 - 資料不齊
    error: '#EF4444',      // 紅色 - 價格偏高
    info: '#3B82F6',       // 藍色 - 提示資訊
  },
  // 增加中性色的細分
  neutral: {
    950: '#0f172a',  // 最深背景
    900: '#1e293b',  // 卡片背景
    800: '#334155',  // 邊框
    700: '#475569',  // 次要邊框
    // ...
  }
}
```

### 9.2 間距系統

```typescript
// 基於 8px grid 的間距系統
const spacing = {
  xs: '4px',    // 0.5rem - 緊密間距
  sm: '8px',    // 1rem - 小間距
  md: '16px',   // 2rem - 預設間距
  lg: '24px',   // 3rem - 區塊間距
  xl: '32px',   // 4rem - 大區塊間距
  '2xl': '48px', // 6rem - Hero 區塊
}
```

### 9.3 字體系統

```typescript
// 建議的字體階層
const typography = {
  display: {
    size: '48px',
    lineHeight: '56px',
    weight: '700',
    use: '重要落地頁標題'
  },
  h1: {
    size: '36px',
    lineHeight: '44px',
    weight: '700',
    use: '頁面主標題'
  },
  h2: {
    size: '24px',
    lineHeight: '32px',
    weight: '600',
    use: '區塊標題'
  },
  h3: {
    size: '20px',
    lineHeight: '28px',
    weight: '600',
    use: '卡片標題'
  },
  body: {
    size: '16px',
    lineHeight: '24px',
    weight: '400',
    use: '預設正文'
  },
  small: {
    size: '14px',
    lineHeight: '20px',
    weight: '400',
    use: '次要資訊'
  },
  tiny: {
    size: '12px',
    lineHeight: '16px',
    weight: '400',
    use: '標籤和提示'
  }
}
```

---

**審查完成日期**: 2025-10-13
**建議複審時間**: 實作改進後 2-3 週

**聯絡方式**: 如有設計相關問題，請參考此文檔或進行後續討論。
