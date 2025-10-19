'use client';

import { memo, type ReactNode } from 'react';
import clsx from 'clsx';

export interface ErrorStateProps {
  title?: string;
  message: string;
  action?: ReactNode;
  className?: string;
}

/**
 * Error state component for error scenarios
 * Inspired by Uiverse.io feedback components
 *
 * Features:
 * - Error icon with pulse animation
 * - Title and error message
 * - Optional retry action
 * - Warning color scheme
 */
export const ErrorState = memo(function ErrorState({
  title = '載入失敗',
  message,
  action,
  className
}: ErrorStateProps) {
  return (
    <div
      className={clsx(
        'flex flex-col items-center justify-center rounded-3xl border border-rose-500/20 bg-rose-500/5 p-12 text-center',
        'animate-fadeIn',
        className
      )}
      role="alert"
      aria-live="assertive"
    >
      {/* Error icon with pulse */}
      <div className="mb-4 relative">
        <div className="absolute inset-0 rounded-full bg-rose-500/20 animate-ping" />
        <div className="relative flex h-16 w-16 items-center justify-center rounded-full bg-rose-500/10 text-rose-400">
          <svg
            className="h-8 w-8"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
            />
          </svg>
        </div>
      </div>

      {/* Title */}
      <h3 className="text-lg font-semibold text-rose-400 mb-2">
        {title}
      </h3>

      {/* Error message */}
      <p className="text-sm text-slate-400 max-w-md mb-6">
        {message}
      </p>

      {/* Action (typically retry button) */}
      {action && (
        <div className="mt-2">
          {action}
        </div>
      )}
    </div>
  );
});
