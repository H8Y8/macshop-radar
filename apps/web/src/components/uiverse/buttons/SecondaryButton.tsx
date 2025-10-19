'use client';

import { memo, type ButtonHTMLAttributes, type ReactNode } from 'react';
import clsx from 'clsx';

export interface SecondaryButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className'> {
  children: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  fullWidth?: boolean;
  variant?: 'outlined' | 'ghost';
  className?: string;
}

/**
 * Secondary button with outlined or ghost style
 * Inspired by Uiverse.io minimalist button designs
 *
 * Features:
 * - Outlined and ghost variants
 * - Hover background fill animation
 * - Loading state with spinner
 * - Multiple size variants
 * - Full accessibility support
 */
export const SecondaryButton = memo(function SecondaryButton({
  children,
  size = 'md',
  loading = false,
  fullWidth = false,
  variant = 'outlined',
  disabled = false,
  className,
  ...props
}: SecondaryButtonProps) {
  const sizeClasses = {
    sm: 'px-4 py-2 text-sm',
    md: 'px-6 py-3 text-base',
    lg: 'px-8 py-4 text-lg'
  };

  const variantClasses = {
    outlined: clsx(
      'border-2 border-brand-500 text-brand-600 dark:text-brand-400',
      'hover:bg-brand-500 hover:text-white hover:border-brand-500',
      'dark:border-brand-400 dark:hover:bg-brand-500'
    ),
    ghost: clsx(
      'border-2 border-transparent text-brand-600 dark:text-brand-400',
      'hover:bg-brand-500/10 hover:border-brand-500/30'
    )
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

        // Hover effects
        'hover:scale-105 active:scale-95',

        // Variant styles
        variantClasses[variant],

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
