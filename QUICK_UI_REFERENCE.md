# UI Components 快速參考指南

## 🎉 Toast 通知

```tsx
import { useToast } from '@/hooks/useToast';

const { success, error, info, warning } = useToast();

success('儲存成功！');
error('載入失敗', { action: { label: '重試', onClick: retry } });
info('正在處理...', { duration: 2000 });
warning('請注意資料可能不完整');
```

## 📭 空狀態

```tsx
import { EmptyListingsState } from '@/components/ui/EmptyState';

<EmptyListingsState onClearFilters={handleClear} />
```

## ❌ 錯誤狀態

```tsx
import { InlineErrorState } from '@/components/ui/ErrorState';

<InlineErrorState
  message="載入失敗"
  onRetry={handleRetry}
  retryCount={retryCount}
/>
```

## ⏳ 載入骨架

```tsx
import { Skeleton } from '@/components/ui/Skeleton';

<Skeleton variant="text" height={20} className="w-full" />
<Skeleton variant="circular" width={40} height={40} />
<Skeleton variant="rectangular" className="w-full h-32" />
```

## 🎨 動畫類別

```tsx
className="animate-shimmer"  // 閃爍效果
className="animate-fadeIn"   // 淡入
className="animate-scaleIn"  // 縮放淡入
```

## 🎯 Hover 效果

```tsx
className="transition-all duration-200 hover:scale-105"
className="group-hover:text-brand-100"
className="group-hover:translate-x-1"
```

## ♿ Focus 樣式

```tsx
className="focus-ring"          // 標準 focus ring
className="focus-ring-inset"    // 內縮 focus ring
```

---

詳細文檔請參考：
- `/apps/web/src/components/ui/README.md`
- `/UI_UX_IMPROVEMENTS_SUMMARY.md`
