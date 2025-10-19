'use client';

import { memo } from 'react';
import clsx from 'clsx';

export interface SkeletonCardProps {
  variant?: 'model' | 'stat' | 'listing';
  className?: string;
}

/**
 * Skeleton loader for card components with shimmer animation
 * Inspired by Uiverse.io skeleton loading designs
 *
 * Features:
 * - Shimmer animation effect
 * - Multiple variants for different card types
 * - Matches existing card layouts
 * - Accessible loading state
 */
export const SkeletonCard = memo(function SkeletonCard({
  variant = 'model',
  className
}: SkeletonCardProps) {
  if (variant === 'stat') {
    return (
      <div
        className={clsx(
          'relative overflow-hidden rounded-2xl border border-slate-200 bg-white/80 p-4 shadow-md',
          'dark:border-white/10 dark:bg-slate-900/60',
          'animate-pulse',
          className
        )}
        role="status"
        aria-label="載入中"
      >
        {/* Shimmer overlay */}
        <div className="absolute inset-0 -translate-x-full animate-[shimmer_2s_infinite] bg-gradient-to-r from-transparent via-white/20 to-transparent" />

        {/* Content skeleton */}
        <div className="space-y-3">
          <div className="h-3 w-16 rounded-full bg-slate-200 dark:bg-slate-700" />
          <div className="h-8 w-24 rounded-lg bg-slate-300 dark:bg-slate-600" />
          <div className="h-2 w-20 rounded-full bg-slate-200 dark:bg-slate-700" />
        </div>
      </div>
    );
  }

  if (variant === 'listing') {
    return (
      <div
        className={clsx(
          'relative overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/40 p-4',
          'animate-pulse',
          className
        )}
        role="status"
        aria-label="載入中"
      >
        {/* Shimmer overlay */}
        <div className="absolute inset-0 -translate-x-full animate-[shimmer_2s_infinite] bg-gradient-to-r from-transparent via-white/5 to-transparent" />

        {/* Content skeleton */}
        <div className="space-y-3">
          <div className="flex items-start justify-between">
            <div className="space-y-2 flex-1">
              <div className="h-4 w-32 rounded-full bg-slate-700" />
              <div className="h-3 w-24 rounded-full bg-slate-800" />
            </div>
            <div className="h-6 w-24 rounded-lg bg-slate-700" />
          </div>

          <div className="flex items-center justify-between">
            <div className="flex gap-2">
              <div className="h-6 w-16 rounded-full bg-slate-800" />
              <div className="h-6 w-16 rounded-full bg-slate-800" />
            </div>
            <div className="h-3 w-16 rounded-full bg-slate-800" />
          </div>
        </div>
      </div>
    );
  }

  // Default: model card variant
  return (
    <div
      className={clsx(
        'relative overflow-hidden rounded-3xl border border-slate-200 bg-gradient-to-br from-white to-slate-50 p-5 shadow-md',
        'dark:border-white/10 dark:from-slate-900/80 dark:to-slate-900/40',
        'animate-pulse',
        className
      )}
      role="status"
      aria-label="載入中"
    >
      {/* Shimmer overlay */}
      <div className="absolute inset-0 -translate-x-full animate-[shimmer_2s_infinite] bg-gradient-to-r from-transparent via-white/10 to-transparent dark:via-white/5" />

      {/* Content skeleton */}
      <div className="space-y-4">
        {/* Header */}
        <div className="flex items-start justify-between">
          <div className="flex-1 space-y-2">
            <div className="h-5 w-40 rounded-lg bg-slate-200 dark:bg-slate-700" />
            <div className="flex gap-2">
              <div className="h-5 w-20 rounded-full bg-slate-100 dark:bg-slate-800" />
              <div className="h-5 w-16 rounded-full bg-slate-100 dark:bg-slate-800" />
            </div>
          </div>
          <div className="h-8 w-8 rounded-full bg-slate-300 dark:bg-slate-600" />
        </div>

        {/* Price section */}
        <div className="rounded-2xl bg-slate-50/80 p-3 dark:bg-slate-900/50">
          <div className="space-y-2">
            <div className="h-3 w-16 rounded-full bg-slate-200 dark:bg-slate-700" />
            <div className="flex items-baseline gap-2">
              <div className="h-7 w-28 rounded-lg bg-slate-300 dark:bg-slate-600" />
              <div className="h-4 w-4 rounded bg-slate-200 dark:bg-slate-700" />
              <div className="h-7 w-28 rounded-lg bg-slate-300 dark:bg-slate-600" />
            </div>
            <div className="h-3 w-32 rounded-full bg-slate-200 dark:bg-slate-700" />
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between">
          <div className="h-7 w-24 rounded-full bg-slate-200 dark:bg-slate-700" />
          <div className="h-4 w-20 rounded-full bg-slate-100 dark:bg-slate-800" />
        </div>
      </div>

      {/* Screen reader text */}
      <span className="sr-only">載入中...</span>
    </div>
  );
});
