'use client';

import clsx from 'clsx';

export interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  retryCount?: number;
  maxRetries?: number;
  suggestions?: string[];
  className?: string;
}

export function ErrorState({
  title = '載入失敗',
  message,
  onRetry,
  retryLabel = '重試',
  retryCount = 0,
  maxRetries = 3,
  suggestions,
  className,
}: ErrorStateProps) {
  const canRetry = onRetry && retryCount < maxRetries;

  return (
    <div
      className={clsx(
        'rounded-3xl border border-rose-200 bg-rose-50/80 p-6 text-center backdrop-blur-sm dark:border-rose-900/50 dark:bg-rose-950/20',
        className
      )}
      role="alert"
    >
      <div className="mb-4 inline-flex items-center justify-center rounded-full bg-rose-100 p-4 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400">
        <svg className="h-12 w-12" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.5}
            d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
          />
        </svg>
      </div>

      <h3 className="text-lg font-semibold text-rose-700 dark:text-rose-300">{title}</h3>
      <p className="mt-2 text-sm text-rose-600 dark:text-rose-400/80">{message}</p>

      {suggestions && suggestions.length > 0 && (
        <div className="mt-4 rounded-2xl bg-rose-100 p-4 text-left dark:bg-rose-950/30">
          <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">可能的解決方案：</p>
          <ul className="mt-2 space-y-1 text-xs text-rose-600 dark:text-rose-400/70">
            {suggestions.map((suggestion, index) => (
              <li key={index} className="flex items-start gap-2">
                <span className="mt-0.5 text-rose-500">•</span>
                <span>{suggestion}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {canRetry && (
        <button
          onClick={onRetry}
          className="mt-4 rounded-2xl bg-rose-200 px-5 py-2.5 text-sm font-semibold text-rose-800 transition-all hover:bg-rose-300 hover:text-rose-900 dark:bg-rose-900/40 dark:text-rose-200 dark:hover:bg-rose-900/60 dark:hover:text-white"
        >
          {retryLabel} {retryCount > 0 && `(${retryCount}/${maxRetries})`}
        </button>
      )}

      {retryCount >= maxRetries && (
        <p className="mt-4 text-xs text-rose-500">
          已達到最大重試次數，請稍後再試或聯繫支援
        </p>
      )}
    </div>
  );
}

// Compact error state for inline use
export function InlineErrorState({
  message,
  onRetry,
  retryCount = 0,
}: {
  message: string;
  onRetry?: () => void;
  retryCount?: number;
}) {
  return (
    <div className="flex items-center justify-center gap-3 rounded-2xl border border-rose-200 bg-rose-50/80 px-4 py-3 dark:border-rose-900/50 dark:bg-rose-950/20">
      <div className="flex-shrink-0 text-rose-600 dark:text-rose-400">
        <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
          />
        </svg>
      </div>
      <p className="flex-1 text-sm text-rose-700 dark:text-rose-300">{message}</p>
      {onRetry && retryCount < 3 && (
        <button
          onClick={onRetry}
          className="flex-shrink-0 text-sm font-medium text-rose-700 underline transition-opacity hover:opacity-80 dark:text-rose-200"
        >
          重試 ({retryCount + 1}/3)
        </button>
      )}
    </div>
  );
}

// Network error with specific suggestions
export function NetworkErrorState({ onRetry, retryCount }: { onRetry?: () => void; retryCount?: number }) {
  return (
    <ErrorState
      title="網路連線失敗"
      message="無法連接到伺服器，請檢查您的網路連線"
      onRetry={onRetry}
      retryCount={retryCount}
      suggestions={[
        '檢查您的網路連線是否正常',
        '嘗試重新整理頁面',
        '清除瀏覽器快取後重試',
        '如果問題持續，請稍後再試',
      ]}
    />
  );
}

// API error with status code
export function APIErrorState({
  statusCode,
  message,
  onRetry,
  retryCount,
}: {
  statusCode?: number;
  message?: string;
  onRetry?: () => void;
  retryCount?: number;
}) {
  const getErrorDetails = (code?: number) => {
    switch (code) {
      case 400:
        return {
          title: '請求錯誤',
          message: '發送的請求格式不正確',
          suggestions: ['檢查篩選條件是否正確', '嘗試重新整理頁面'],
        };
      case 404:
        return {
          title: '找不到資料',
          message: '請求的資源不存在',
          suggestions: ['檢查網址是否正確', '返回首頁重新搜尋'],
        };
      case 429:
        return {
          title: '請求過於頻繁',
          message: '請稍後再試',
          suggestions: ['請等待幾分鐘後再試', '避免過於頻繁地重新整理'],
        };
      case 500:
      case 502:
      case 503:
        return {
          title: '伺服器錯誤',
          message: '伺服器暫時無法處理請求',
          suggestions: ['請稍後再試', '如果問題持續，請聯繫支援'],
        };
      default:
        return {
          title: '載入失敗',
          message: message || '發生未知錯誤',
          suggestions: ['請嘗試重新載入', '如果問題持續，請聯繫支援'],
        };
    }
  };

  const details = getErrorDetails(statusCode);

  return (
    <ErrorState
      title={details.title}
      message={`${details.message}${statusCode ? ` (錯誤代碼: ${statusCode})` : ''}`}
      onRetry={onRetry}
      retryCount={retryCount}
      suggestions={details.suggestions}
    />
  );
}
