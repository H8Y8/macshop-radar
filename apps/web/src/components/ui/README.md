# UI Components Library

這個目錄包含可重用的 UI 組件，用於改善 MacShop Radar 的使用者體驗。

## 組件列表

### Toast 通知系統

用於顯示即時的使用者回饋訊息。

#### 基本使用

```tsx
import { Toast, ToastContainer } from '@/components/ui/Toast';
import { useToast } from '@/hooks/useToast';

function MyComponent() {
  const { toasts, success, error, info, warning } = useToast();

  const handleClick = () => {
    success('操作成功！');
  };

  return (
    <>
      <button onClick={handleClick}>執行操作</button>

      <ToastContainer>
        {toasts.map((toast) => (
          <Toast key={toast.id} {...toast} />
        ))}
      </ToastContainer>
    </>
  );
}
```

#### 變體

- `success` - 綠色，用於成功訊息
- `error` - 紅色，用於錯誤訊息
- `info` - 藍色，用於資訊提示
- `warning` - 黃色，用於警告訊息

#### 帶有動作按鈕

```tsx
success('已套用篩選', {
  action: {
    label: '復原',
    onClick: () => handleUndo()
  }
});
```

---

### EmptyState 空狀態

用於顯示沒有資料時的友善提示。

#### 基本使用

```tsx
import { EmptyState } from '@/components/ui/EmptyState';

<EmptyState
  title="找不到符合的貼文"
  description="試試調整篩選條件或擴大時間範圍"
  action={{
    label: '清除所有篩選',
    onClick: handleClearFilters
  }}
/>
```

#### 預設變體

```tsx
import { EmptyListingsState, EmptySearchState, EmptyModelDetailState } from '@/components/ui/EmptyState';

// 列表為空
<EmptyListingsState onClearFilters={handleClearFilters} />

// 搜尋無結果
<EmptySearchState />

// 型號詳情無資料
<EmptyModelDetailState />
```

---

### ErrorState 錯誤狀態

用於顯示錯誤訊息和重試選項。

#### 基本使用

```tsx
import { ErrorState } from '@/components/ui/ErrorState';

<ErrorState
  title="載入失敗"
  message="無法連接到伺服器"
  onRetry={handleRetry}
  retryCount={retryCount}
  suggestions={[
    '檢查您的網路連線',
    '嘗試重新整理頁面'
  ]}
/>
```

#### Inline 版本（用於列表中）

```tsx
import { InlineErrorState } from '@/components/ui/ErrorState';

<InlineErrorState
  message="載入失敗"
  onRetry={handleRetry}
  retryCount={retryCount}
/>
```

#### API 錯誤（自動判斷錯誤類型）

```tsx
import { APIErrorState } from '@/components/ui/ErrorState';

<APIErrorState
  statusCode={500}
  message="伺服器錯誤"
  onRetry={handleRetry}
/>
```

#### 網路錯誤

```tsx
import { NetworkErrorState } from '@/components/ui/ErrorState';

<NetworkErrorState onRetry={handleRetry} />
```

---

### Skeleton 載入骨架

用於顯示內容載入中的佔位符，帶有閃爍動畫。

#### 基本使用

```tsx
import { Skeleton } from '@/components/ui/Skeleton';

<Skeleton variant="text" width={200} height={20} />
<Skeleton variant="circular" width={40} height={40} />
<Skeleton variant="rectangular" width="100%" height={100} />
```

#### 預設變體

```tsx
import {
  TextSkeleton,
  AvatarSkeleton,
  CardSkeleton,
  TableRowSkeleton,
  StatsCardSkeleton
} from '@/components/ui/Skeleton';

// 多行文字
<TextSkeleton lines={3} />

// 頭像
<AvatarSkeleton size={48} />

// 卡片
<CardSkeleton />

// 表格行
<TableRowSkeleton columns={7} />

// 統計卡片
<StatsCardSkeleton />
```

#### 關閉閃爍動畫

```tsx
<Skeleton shimmer={false} />
```

---

## 設計原則

### 一致性
所有組件遵循相同的設計語言：
- 圓角：`rounded-2xl` (16px) 或 `rounded-3xl` (24px)
- 間距：基於 8px 網格系統
- 顏色：使用品牌色和語義色

### 無障礙性
所有組件都包含適當的 ARIA 屬性：
- `role` 和 `aria-label`
- 鍵盤導航支援
- 螢幕閱讀器友善

### 動畫
所有動畫都遵循 `prefers-reduced-motion` 偏好設定

### 響應式
組件在不同螢幕尺寸下都能正常工作

---

## Tailwind 自訂動畫

專案已添加以下自訂動畫（在 `tailwind.config.ts`）：

### shimmer
```tsx
className="animate-shimmer"
```
閃爍效果，用於載入狀態

### fadeIn
```tsx
className="animate-fadeIn"
```
淡入動畫，用於新內容出現

### scaleIn
```tsx
className="animate-scaleIn"
```
縮放淡入，用於模態框或卡片

---

## 使用範例

### 完整的列表組件範例

```tsx
'use client';

import { useState } from 'react';
import { EmptyListingsState } from '@/components/ui/EmptyState';
import { InlineErrorState } from '@/components/ui/ErrorState';
import { Skeleton } from '@/components/ui/Skeleton';
import { Toast, ToastContainer } from '@/components/ui/Toast';
import { useToast } from '@/hooks/useToast';

export function MyListComponent() {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<any[]>([]);
  const { toasts, success, error: showError } = useToast();

  const handleFetch = async () => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/data');
      if (!response.ok) throw new Error('載入失敗');

      const data = await response.json();
      setItems(data);
      success('資料載入成功');
    } catch (err) {
      const message = err instanceof Error ? err.message : '載入失敗';
      setError(message);
      showError(message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      <div className="space-y-4">
        {isLoading && (
          <>
            <Skeleton variant="text" height={20} />
            <Skeleton variant="text" height={20} />
            <Skeleton variant="text" height={20} />
          </>
        )}

        {error && (
          <InlineErrorState
            message={error}
            onRetry={handleFetch}
          />
        )}

        {!isLoading && !error && items.length === 0 && (
          <EmptyListingsState onClearFilters={() => {}} />
        )}

        {items.map((item) => (
          <div key={item.id}>{item.name}</div>
        ))}
      </div>

      <ToastContainer>
        {toasts.map((toast) => (
          <Toast key={toast.id} {...toast} />
        ))}
      </ToastContainer>
    </>
  );
}
```

---

## 貢獻指南

新增組件時，請確保：

1. **TypeScript 型別定義完整**
2. **包含 JSDoc 註釋**
3. **遵循現有的設計系統**
4. **提供使用範例**
5. **考慮無障礙性**
6. **響應式設計**
7. **更新此 README**
