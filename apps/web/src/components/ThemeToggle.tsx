'use client';

import { useState, useRef, useEffect } from 'react';
import { useTheme } from '@/hooks/useTheme';
import type { Theme } from '@/contexts/ThemeContext';
import clsx from 'clsx';

const themes: { value: Theme; label: string; icon: JSX.Element }[] = [
  {
    value: 'light',
    label: '淺色',
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z"
        />
      </svg>
    ),
  },
  {
    value: 'dark',
    label: '深色',
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"
        />
      </svg>
    ),
  },
  {
    value: 'system',
    label: '系統',
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
        />
      </svg>
    ),
  },
];

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  // Close dropdown on escape key
  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('keydown', handleEscape);
    }

    return () => {
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen]);

  const currentTheme = themes.find((t) => t.value === theme) || themes[2];

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={clsx(
          "flex items-center gap-2 rounded-2xl border px-3 py-1.5 text-sm transition-all",
          "hover:scale-105",
          "bg-white border-slate-300 text-slate-700 hover:border-brand-500/50 hover:bg-slate-50",
          "dark:bg-slate-800/50 dark:border-slate-700 dark:text-slate-200 dark:hover:border-brand-500/50 dark:hover:bg-slate-800"
        )}
        aria-label="切換主題"
        aria-expanded={isOpen}
        aria-haspopup="true"
      >
        <span className="text-slate-600 dark:text-slate-400">
          {currentTheme.icon}
        </span>
        <span className="hidden sm:inline">{currentTheme.label}</span>
        <svg
          className={clsx(
            "h-4 w-4 transition-transform duration-200",
            isOpen && "rotate-180"
          )}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {isOpen && (
        <div
          className={clsx(
            "absolute right-0 top-full mt-2 min-w-[140px] overflow-hidden rounded-2xl border shadow-xl animate-scaleIn",
            "origin-top-right",
            "bg-white border-slate-200",
            "dark:bg-slate-900 dark:border-slate-700"
          )}
          role="menu"
          aria-orientation="vertical"
        >
          {themes.map((themeOption) => (
            <button
              key={themeOption.value}
              type="button"
              onClick={() => {
                setTheme(themeOption.value);
                setIsOpen(false);
              }}
              className={clsx(
                "flex w-full items-center gap-3 px-4 py-3 text-sm transition-colors",
                theme === themeOption.value
                  ? "bg-brand-50 text-brand-700 dark:bg-brand-950/30 dark:text-brand-300"
                  : "text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"
              )}
              role="menuitem"
            >
              <span
                className={clsx(
                  theme === themeOption.value
                    ? "text-brand-600 dark:text-brand-400"
                    : "text-slate-500 dark:text-slate-400"
                )}
              >
                {themeOption.icon}
              </span>
              <span className="flex-1 text-left">{themeOption.label}</span>
              {theme === themeOption.value && (
                <svg
                  className="h-4 w-4 text-brand-600 dark:text-brand-400"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
