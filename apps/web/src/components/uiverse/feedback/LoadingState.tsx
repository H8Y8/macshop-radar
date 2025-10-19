'use client';

import { memo } from 'react';
import clsx from 'clsx';
import { Spinner } from '../loaders';

export interface LoadingStateProps {
  message?: string;
  className?: string;
}

/**
 * Loading state component for data fetching scenarios
 * Inspired by Uiverse.io feedback components
 *
 * Features:
 * - Spinner with pulse animation
 * - Optional loading message
 * - Centered layout
 */
export const LoadingState = memo(function LoadingState({
  message = '載入中...',
  className
}: LoadingStateProps) {
  return (
    <div
      className={clsx(
        'flex flex-col items-center justify-center rounded-3xl border border-slate-800 bg-slate-900/40 p-12 text-center',
        className
      )}
      role="status"
      aria-live="polite"
    >
      {/* Spinner */}
      <Spinner size="lg" variant="pulse" className="mb-4" />

      {/* Loading message */}
      <p className="text-sm text-slate-400">
        {message}
      </p>
    </div>
  );
});
