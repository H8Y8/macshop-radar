# AI 解析備援系統設置指南

## 📋 概述

此備援系統為 `scrape-ptt` Edge Function 提供雙層 AI 解析能力：

1. **主要引擎**：Google Gemini 2.5 Flash Lite
2. **備援引擎**：OpenAI GPT-4o-mini（當 Gemini 遇到 429 錯誤時自動啟用）

## 🎯 備援觸發條件

當 Gemini API 返回以下錯誤時，系統會自動切換到 OpenAI：

- HTTP 429 (Too Many Requests)
- RESOURCE_EXHAUSTED 錯誤
- Quota exceeded 相關錯誤

## 💰 成本分析

### OpenAI GPT-4o-mini 定價 (2025)

| 項目 | 成本 |
|------|------|
| Input tokens | $0.15 / million tokens |
| Output tokens | $0.60 / million tokens |
| 平均每篇解析成本 | 約 $0.0003 - $0.0008 |

**為什麼選擇 GPT-4o-mini？**
- ✅ 成本最低（比 GPT-4o 便宜 94%）
- ✅ 速度快，適合即時解析
- ✅ 原生支援 JSON mode，輸出穩定
- ✅ 對於產品資訊提取任務效果足夠

## 🔧 在 Supabase 設置 OpenAI API Key

### 步驟 1：取得 OpenAI API Key

1. 前往 [OpenAI Platform](https://platform.openai.com/)
2. 登入您的帳號
3. 點擊右上角頭像 → **API keys**
4. 點擊 **+ Create new secret key**
5. 輸入名稱（例如：`macshop-radar-fallback`）
6. 複製生成的 API key（格式：`sk-proj-...`）

⚠️ **重要**：API key 只會顯示一次，請妥善保存！

### 步驟 2：在 Supabase Dashboard 設置環境變數

#### 方法 A：透過 Supabase Dashboard（推薦）

1. 前往 [Supabase Dashboard](https://supabase.com/dashboard)
2. 選擇你的專案（macshop-radar）
3. 點擊左側選單的 **Settings** ⚙️
4. 點擊 **Edge Functions**
5. 找到 **Environment variables** 區塊
6. 點擊 **Add variable**
7. 輸入以下資訊：
   - **Name**: `OPENAI_API_KEY`
   - **Value**: 貼上你的 OpenAI API key（`sk-proj-...`）
8. 點擊 **Save**

#### 方法 B：透過 Supabase CLI

```bash
# 設置環境變數
supabase secrets set OPENAI_API_KEY=sk-proj-your-key-here

# 驗證設置
supabase secrets list
```

### 步驟 3：重新部署 Edge Function

設置環境變數後，需要重新部署才會生效：

```bash
# 部署 scrape-ptt function
supabase functions deploy scrape-ptt

# 或部署所有 functions
supabase functions deploy
```

### 步驟 4：驗證設置

測試 Edge Function 是否能正確讀取 API key：

```bash
# 本地測試
curl -i --location --request POST 'http://127.0.0.1:54321/functions/v1/scrape-ptt' \
  --header 'Authorization: Bearer YOUR_ANON_KEY' \
  --header 'Content-Type: application/json'

# 遠端測試（部署後）
curl -i --location --request POST 'https://YOUR_PROJECT.supabase.co/functions/v1/scrape-ptt' \
  --header 'Authorization: Bearer YOUR_ANON_KEY' \
  --header 'Content-Type: application/json'
```

在 logs 中應該會看到：
```
✓ OpenAI fallback available (GPT-4o-mini)
```

## 📊 工作流程

```mermaid
graph TD
    A[開始解析 PTT 文章] --> B{Gemini API 可用?}
    B -->|是| C[使用 Gemini 解析]
    B -->|否| H[使用規則解析]
    C --> D{解析成功?}
    D -->|是| I[返回結果]
    D -->|否| E{是 429 錯誤?}
    E -->|是| F{OpenAI API 可用?}
    E -->|否| H
    F -->|是| G[使用 OpenAI 解析]
    F -->|否| H
    G --> I
    H --> I
```

## 🔍 監控與 Logs

### 查看 Function Logs

在 Supabase Dashboard：
1. 前往 **Edge Functions**
2. 點擊 `scrape-ptt`
3. 查看 **Logs** 標籤

### 關鍵 Log 訊息

**正常運行：**
```
✓ OpenAI fallback available (GPT-4o-mini)
✓ AI parsing successful (confidence: 0.85): https://...
```

**Gemini 限流，啟用備援：**
```
✗ Gemini parsing failed for https://...: 429
→ Gemini rate limited (429), trying OpenAI fallback...
✓ OpenAI fallback successful (confidence: 0.82): https://...
```

**OpenAI 也失敗，使用規則解析：**
```
✗ OpenAI fallback also failed for https://...: Error message
→ Falling back to rule-based parsing
```

## 💡 最佳實踐

### 1. 成本控制

- 只在 Gemini 429 錯誤時才啟用 OpenAI（已實現）
- 設置 OpenAI API 的 usage limits：
  - 前往 [OpenAI Billing](https://platform.openai.com/account/billing)
  - 設置每月預算上限（建議 $5-10）

### 2. 監控使用量

#### OpenAI Dashboard
- 前往 [OpenAI Usage](https://platform.openai.com/usage)
- 監控每日 API 調用次數和成本

#### Supabase Logs
- 定期檢查 Edge Function logs
- 統計備援觸發頻率

### 3. 優化策略

如果 Gemini 429 錯誤頻繁：

**選項 1：增加 Gemini rate limit 等待時間**
```typescript
// 在 index.ts 中調整
const BASE_DELAY = 6000; // 從 4s 增加到 6s
```

**選項 2：升級 Gemini API 方案**
- 考慮 Gemini API 付費方案以提高配額

**選項 3：混合策略**
- 將部分流量直接分配給 OpenAI
- 例如：奇數文章用 Gemini，偶數用 OpenAI

## 🚨 故障排除

### 問題 1：環境變數未生效

**症狀：**
```
⚠️  OPENAI_API_KEY not set - OpenAI fallback unavailable
```

**解決方案：**
1. 確認在 Supabase Dashboard 正確設置
2. 重新部署 Edge Function
3. 檢查 API key 格式（應該以 `sk-proj-` 開頭）

### 問題 2：OpenAI API 403/401 錯誤

**症狀：**
```
OpenAI API error: 401
```

**解決方案：**
1. 檢查 API key 是否有效
2. 確認 OpenAI 帳號有剩餘額度
3. 前往 [OpenAI Billing](https://platform.openai.com/account/billing) 檢查

### 問題 3：成本過高

**解決方案：**
1. 檢查是否有異常高頻率的 429 錯誤
2. 考慮提高 Gemini 的 rate limit 間隔
3. 在 OpenAI Dashboard 設置月度預算上限

## 📝 環境變數總覽

| 變數名稱 | 用途 | 必要性 | 範例值 |
|---------|------|--------|--------|
| `GEMINI_API_KEY` | 主要 AI 解析引擎 | 建議 | `AIza...` |
| `OPENAI_API_KEY` | 備援 AI 解析引擎 | 選填 | `sk-proj-...` |
| `SUPABASE_URL` | Supabase 專案 URL | 必要 | 自動注入 |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase 服務金鑰 | 必要 | 自動注入 |

## 🔗 相關資源

- [OpenAI API 文件](https://platform.openai.com/docs)
- [OpenAI Pricing](https://openai.com/api/pricing/)
- [Supabase Edge Functions 文件](https://supabase.com/docs/guides/functions)
- [GPT-4o-mini 模型介紹](https://openai.com/index/gpt-4o-mini-advancing-cost-efficient-intelligence/)

---

**最後更新：** 2025-10-17
**文件版本：** 1.0
