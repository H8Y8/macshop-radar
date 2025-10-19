'use client';

import { memo, type ButtonHTMLAttributes, type ReactNode } from 'react';
import clsx from 'clsx';

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className'> {
  children: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  variant?: 'primary' | 'secondary' | 'ghost';
  'aria-label': string; // Required for accessibility
  className?: string;
}

/**
 * Circular icon-only button with hover effects
 * Inspired by Uiverse.io floating action button designs
 *
 * Features:
 * - Circular shape
 * - Multiple variants (primary, secondary, ghost)
 * - Pulse animation on hover
 * - Perfect for icons, FABs, and action buttons
 * - ARIA-required for screen readers
 */
export const IconButton = memo(function IconButton({
  children,
  size = 'md',
  variant = 'primary',
  disabled = false,
  className,
  ...props
}: IconButtonProps) {
  const sizeClasses = {
    sm: 'h-8 w-8 text-sm',
    md: 'h-10 w-10 text-base',
    lg: 'h-12 w-12 text-lg'
  };

  const variantClasses = {
    primary: clsx(
      'bg-gradient-to-br from-brand-500 to-brand-600',
      'text-white shadow-lg shadow-brand-500/30',
      'hover:shadow-xl hover:shadow-brand-500/40',
      'dark:shadow-brand-500/20 dark:hover:shadow-brand-500/30'
    ),
    secondary: clsx(
      'border-2 border-brand-500 text-brand-600',
      'hover:bg-brand-500 hover:text-white',
      'dark:border-brand-400 dark:text-brand-400',
      'dark:hover:bg-brand-500 dark:hover:text-white'
    ),
    ghost: clsx(
      'bg-slate-100 text-slate-700 hover:bg-slate-200',
      'dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
    )
  };

  return (
    <button
      type="button"
      disabled={disabled}
      className={clsx(
        // Base styles
        'relative inline-flex items-center justify-center',
        'rounded-full font-medium transition-all duration-300',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 focus-visible:ring-offset-2',

        // Hover effects
        'hover:scale-110 active:scale-95',

        // Pulse ring on hover (only for primary)
        variant === 'primary' && [
          'before:absolute before:inset-0 before:rounded-full',
          'before:bg-brand-500/30 before:scale-0',
          'before:transition-transform before:duration-300',
          'hover:before:scale-150 hover:before:opacity-0'
        ],

        // Variant styles
        variantClasses[variant],

        // Disabled state
        disabled
          ? 'opacity-50 cursor-not-allowed hover:scale-100'
          : 'cursor-pointer',

        // Size
        sizeClasses[size],

        // Custom classes
        className
      )}
      {...props}
    >
      {/* Icon content */}
      <span className="relative z-10 flex items-center justify-center">
        {children}
      </span>
    </button>
  );
});
