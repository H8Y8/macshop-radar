'use client';

import clsx from 'clsx';

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: {
    label: string;
    onClick: () => void;
  };
  className?: string;
}

const defaultIcon = (
  <svg className="h-12 w-12" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={1.5}
      d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4"
    />
  </svg>
);

export function EmptyState({
  icon = defaultIcon,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={clsx(
        'flex flex-col items-center justify-center rounded-3xl border border-slate-200 bg-white/80 py-12 px-6 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900/40',
        className
      )}
    >
      <div className="mb-4 inline-flex items-center justify-center rounded-full bg-slate-100 p-4 text-slate-400 dark:bg-slate-800/50 dark:text-slate-500">
        {icon}
      </div>

      <h3 className="text-lg font-semibold text-slate-700 dark:text-slate-300">{title}</h3>

      {description && (
        <p className="mt-2 max-w-sm text-sm text-slate-500">{description}</p>
      )}

      {action && (
        <button
          onClick={action.onClick}
          className="mt-6 rounded-2xl bg-brand-100 px-5 py-2.5 text-sm font-semibold text-brand-700 transition-all hover:bg-brand-200 hover:text-brand-800 dark:bg-brand-500/10 dark:text-brand-400 dark:hover:bg-brand-500/20 dark:hover:text-brand-300"
        >
          {action.label}
        </button>
      )}
    </div>
  );
}

// Pre-configured variants for common scenarios
export function EmptyListingsState({ onClearFilters }: { onClearFilters?: () => void }) {
  return (
    <EmptyState
      icon={
        <svg className="h-12 w-12" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.5}
            d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
          />
        </svg>
      }
      title="找不到符合的貼文"
      description="試試調整篩選條件或擴大時間範圍，也許能找到您要的商品"
      action={
        onClearFilters
          ? {
              label: '清除所有篩選',
              onClick: onClearFilters,
            }
          : undefined
      }
    />
  );
}

export function EmptySearchState() {
  return (
    <EmptyState
      icon={
        <svg className="h-12 w-12" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.5}
            d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"
          />
        </svg>
      }
      title="尚無資料"
      description="目前還沒有任何貼文資料，請稍後再試"
    />
  );
}

export function EmptyModelDetailState() {
  return (
    <EmptyState
      icon={
        <svg className="h-12 w-12" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.5}
            d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
          />
        </svg>
      }
      title="暫無統計資料"
      description="這個型號目前沒有足夠的交易資料來生成統計"
    />
  );
}
