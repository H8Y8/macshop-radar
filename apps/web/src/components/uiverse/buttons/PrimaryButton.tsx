'use client';

import { memo, type ButtonHTMLAttributes, type ReactNode } from 'react';
import clsx from 'clsx';

export interface PrimaryButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className'> {
  children: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  fullWidth?: boolean;
  className?: string;
}

/**
 * Primary button with gradient background and hover animations
 * Inspired by Uiverse.io modern button designs
 *
 * Features:
 * - Gradient background animation
 * - Hover scale effect
 * - Loading state with spinner
 * - Multiple size variants
 * - Full accessibility support
 */
export const PrimaryButton = memo(function PrimaryButton({
  children,
  size = 'md',
  loading = false,
  fullWidth = false,
  disabled = false,
  className,
  ...props
}: PrimaryButtonProps) {
  const sizeClasses = {
    sm: 'px-4 py-2 text-sm',
    md: 'px-6 py-3 text-base',
    lg: 'px-8 py-4 text-lg'
  };

  return (
    <button
      type="button"
      disabled={disabled || loading}
      className={clsx(
        // Base styles
        'relative inline-flex items-center justify-center gap-2 overflow-hidden',
        'rounded-2xl font-semibold transition-all duration-300',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 focus-visible:ring-offset-2',

        // Gradient background with animation
        'bg-gradient-to-r from-brand-500 via-brand-600 to-brand-500',
        'bg-[length:200%_100%] bg-left',
        'hover:bg-right',

        // Shadow effects
        'shadow-lg shadow-brand-500/30',
        'hover:shadow-xl hover:shadow-brand-500/40',

        // Hover effects
        'hover:scale-105 active:scale-95',

        // Text color
        'text-white',

        // Disabled state
        disabled || loading
          ? 'opacity-50 cursor-not-allowed hover:scale-100'
          : 'cursor-pointer',

        // Size
        sizeClasses[size],

        // Full width
        fullWidth && 'w-full',

        // Custom classes
        className
      )}
      {...props}
    >
      {/* Shine effect overlay */}
      <span
        className={clsx(
          'absolute inset-0 -translate-x-full transition-transform duration-700',
          'bg-gradient-to-r from-transparent via-white/20 to-transparent',
          !disabled && !loading && 'hover:translate-x-full'
        )}
        aria-hidden="true"
      />

      {/* Loading spinner */}
      {loading && (
        <svg
          className="h-5 w-5 animate-spin"
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 24 24"
          aria-hidden="true"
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
      )}

      {/* Button content */}
      <span className="relative z-10">{children}</span>
    </button>
  );
});
