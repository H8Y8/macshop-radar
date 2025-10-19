'use client';

import { memo, type ButtonHTMLAttributes, type ReactNode } from 'react';
import clsx from 'clsx';

export interface ToggleButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className'> {
  children: ReactNode;
  active?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

/**
 * Toggle/Chip button for selection states
 * Inspired by Uiverse.io toggle and chip button designs
 *
 * Features:
 * - Active/inactive state styling
 * - Smooth state transitions
 * - Chip-style design
 * - Perfect for filters, intent selection, time ranges
 */
export const ToggleButton = memo(function ToggleButton({
  children,
  active = false,
  size = 'md',
  disabled = false,
  className,
  ...props
}: ToggleButtonProps) {
  const sizeClasses = {
    sm: 'px-3 py-1.5 text-sm',
    md: 'px-6 py-3 text-base',
    lg: 'px-8 py-4 text-lg'
  };

  return (
    <button
      type="button"
      disabled={disabled}
      role="switch"
      aria-checked={active}
      className={clsx(
        // Base styles
        'relative inline-flex items-center justify-center gap-2',
        'rounded-2xl font-semibold transition-all duration-300',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 focus-visible:ring-offset-2',

        // Active state
        active ? [
          'bg-white text-slate-900',
          'shadow-lg shadow-white/20',
          'scale-105',
          'dark:bg-white dark:text-slate-900'
        ] : [
          'border border-slate-700 text-slate-300',
          'hover:border-slate-500 hover:text-white',
          'dark:border-slate-700 dark:text-slate-300',
          'dark:hover:border-slate-500 dark:hover:text-white'
        ],

        // Hover effects (only when not active)
        !active && 'hover:scale-105',
        'active:scale-95',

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
      {/* Active indicator dot */}
      {active && (
        <span
          className="absolute -top-1 -right-1 flex h-3 w-3"
          aria-hidden="true"
        >
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-400 opacity-75" />
          <span className="relative inline-flex h-3 w-3 rounded-full bg-brand-500" />
        </span>
      )}

      {/* Button content */}
      <span className="relative z-10">{children}</span>
    </button>
  );
});
