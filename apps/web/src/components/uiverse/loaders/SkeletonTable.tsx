'use client';

import { memo } from 'react';
import clsx from 'clsx';

export interface SkeletonTableProps {
  rows?: number;
  className?: string;
}

/**
 * Skeleton loader for table rows with shimmer animation
 * Inspired by Uiverse.io skeleton loading designs
 *
 * Features:
 * - Shimmer animation effect
 * - Configurable row count
 * - Matches existing table layout
 * - Accessible loading state
 */
export const SkeletonTable = memo(function SkeletonTable({
  rows = 5,
  className
}: SkeletonTableProps) {
  return (
    <div
      className={clsx('space-y-0', className)}
      role="status"
      aria-label="載入中"
    >
      {Array.from({ length: rows }).map((_, index) => (
        <div
          key={index}
          className="relative overflow-hidden border-b border-slate-900 bg-slate-900/20 px-4 py-3 animate-pulse"
          style={{ animationDelay: `${index * 100}ms` }}
        >
          {/* Shimmer overlay */}
          <div className="absolute inset-0 -translate-x-full animate-[shimmer_2s_infinite] bg-gradient-to-r from-transparent via-white/5 to-transparent" />

          {/* Row skeleton - matches table structure */}
          <div className="grid grid-cols-6 gap-4 items-center">
            {/* Capacity/spec column */}
            <div className="h-4 w-16 rounded-full bg-slate-700" />

            {/* Color column */}
            <div className="h-4 w-20 rounded-full bg-slate-700" />

            {/* Price column (right-aligned) */}
            <div className="h-4 w-24 rounded-lg bg-slate-600 ml-auto" />

            {/* Deviation column (right-aligned) */}
            <div className="h-6 w-16 rounded-full bg-slate-700 ml-auto" />

            {/* Trade type column */}
            <div className="h-4 w-12 rounded-full bg-slate-700" />

            {/* Time column (right-aligned) */}
            <div className="h-4 w-16 rounded-full bg-slate-700 ml-auto" />
          </div>
        </div>
      ))}

      {/* Screen reader text */}
      <span className="sr-only">載入中...</span>
    </div>
  );
});
