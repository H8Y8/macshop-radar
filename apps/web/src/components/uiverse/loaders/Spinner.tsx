'use client';

import { memo } from 'react';
import clsx from 'clsx';

export interface SpinnerProps {
  size?: 'sm' | 'md' | 'lg';
  variant?: 'default' | 'dots' | 'pulse';
  className?: string;
}

/**
 * Modern spinner/loader component
 * Inspired by Uiverse.io loader designs
 *
 * Features:
 * - Multiple animation variants
 * - Multiple sizes
 * - Smooth animations
 * - Accessible loading state
 */
export const Spinner = memo(function Spinner({
  size = 'md',
  variant = 'default',
  className
}: SpinnerProps) {
  const sizeClasses = {
    sm: 'h-4 w-4',
    md: 'h-8 w-8',
    lg: 'h-12 w-12'
  };

  const dotSizeClasses = {
    sm: 'h-1.5 w-1.5',
    md: 'h-2.5 w-2.5',
    lg: 'h-4 w-4'
  };

  if (variant === 'dots') {
    return (
      <div
        className={clsx('flex items-center gap-1', className)}
        role="status"
        aria-label="載入中"
      >
        <span
          className={clsx(
            'rounded-full bg-brand-500 animate-bounce',
            dotSizeClasses[size]
          )}
          style={{ animationDelay: '0ms' }}
        />
        <span
          className={clsx(
            'rounded-full bg-brand-500 animate-bounce',
            dotSizeClasses[size]
          )}
          style={{ animationDelay: '150ms' }}
        />
        <span
          className={clsx(
            'rounded-full bg-brand-500 animate-bounce',
            dotSizeClasses[size]
          )}
          style={{ animationDelay: '300ms' }}
        />
        <span className="sr-only">載入中...</span>
      </div>
    );
  }

  if (variant === 'pulse') {
    return (
      <div
        className={clsx('relative flex items-center justify-center', className)}
        role="status"
        aria-label="載入中"
      >
        {/* Outer pulse ring */}
        <span
          className={clsx(
            'absolute inline-flex rounded-full bg-brand-400 opacity-75 animate-ping',
            sizeClasses[size]
          )}
        />

        {/* Inner solid circle */}
        <span
          className={clsx(
            'relative inline-flex rounded-full bg-brand-500',
            size === 'sm' && 'h-3 w-3',
            size === 'md' && 'h-6 w-6',
            size === 'lg' && 'h-9 w-9'
          )}
        />

        <span className="sr-only">載入中...</span>
      </div>
    );
  }

  // Default: spinning circle
  return (
    <div
      className={clsx('inline-block', className)}
      role="status"
      aria-label="載入中"
    >
      <svg
        className={clsx('animate-spin text-brand-500', sizeClasses[size])}
        xmlns="http://www.w3.org/2000/svg"
        fill="none"
        viewBox="0 0 24 24"
      >
        <circle
          className="opacity-25"
          cx="12"
          cy="12"
          r="10"
          stroke="currentColor"
          strokeWidth="4"
        />
        <path
          className="opacity-75"
          fill="currentColor"
          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
        />
      </svg>
      <span className="sr-only">載入中...</span>
    </div>
  );
});
