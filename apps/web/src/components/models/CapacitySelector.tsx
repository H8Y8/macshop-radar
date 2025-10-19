'use client';

import { memo } from "react";
import clsx from "clsx";
import type { CapacityVariant, MacVariant } from "@/types/model";

interface CapacitySelectorProps {
  variants: (CapacityVariant | MacVariant)[];
  selectedKey: string;
  onSelect: (normalizedKey: string) => void;
  activeIntent: "sale" | "wanted";
}

export const CapacitySelector = memo(function CapacitySelector({
  variants,
  selectedKey,
  onSelect,
  activeIntent
}: CapacitySelectorProps) {
  if (variants.length === 0) {
    return null;
  }

  // Show single variant without selector (no need to switch)
  if (variants.length === 1) {
    return null;
  }

  return (
    <section className="space-y-3">
      <div>
        <h3 className="text-lg font-semibold text-white mb-1">選擇容量/規格</h3>
        <p className="text-sm text-slate-400">
          查看不同配置的價格行情（顯示 14 天內統計樣本數）
        </p>
      </div>

      {/* Desktop: Grid layout */}
      <div className="hidden md:grid md:grid-cols-4 lg:grid-cols-6 gap-2">
        {variants.map((variant) => {
          const stats = activeIntent === "sale" ? variant.saleStats : variant.wantedStats;
          const sampleSize = stats?.sampleSize || 0;
          const isSelected = variant.normalizedKey === selectedKey;
          const hasData = sampleSize > 0;

          return (
            <button
              key={variant.normalizedKey}
              type="button"
              onClick={() => onSelect(variant.normalizedKey)}
              disabled={!hasData}
              className={clsx(
                "group relative flex flex-col items-center gap-2 rounded-2xl border p-4 transition-all duration-200",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950",
                isSelected && hasData && [
                  "border-brand-500 bg-brand-500/10 shadow-sm",
                  "ring-2 ring-brand-500/30"
                ],
                !isSelected && hasData && [
                  "border-slate-700 bg-slate-900/40 hover:border-slate-600 hover:bg-slate-900/60",
                  "hover:shadow-sm hover:shadow-slate-900/50"
                ],
                !hasData && [
                  "border-slate-800 bg-slate-900/20 cursor-not-allowed opacity-40"
                ]
              )}
              aria-label={`選擇 ${getVariantLabel(variant)}`}
              aria-pressed={isSelected}
              aria-disabled={!hasData}
            >
              {/* Selection indicator */}
              {isSelected && hasData && (
                <div className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-brand-500 shadow-sm">
                  <svg className="h-3 w-3 text-white" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                  </svg>
                </div>
              )}

              {/* Variant label */}
              <div className={clsx(
                "text-center text-sm font-semibold transition-colors",
                isSelected && hasData ? "text-brand-300" : "text-white",
                !hasData && "text-slate-600"
              )}>
                {getVariantLabel(variant)}
              </div>

              {/* Sample size badge */}
              {hasData ? (
                <div className={clsx(
                  "text-xs font-medium transition-colors",
                  isSelected ? "text-brand-400" : "text-slate-400"
                )}>
                  {sampleSize} 筆
                </div>
              ) : (
                <div className="text-xs text-slate-600">
                  無資料
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Mobile: Horizontal scroll */}
      <div className="md:hidden overflow-x-auto -mx-4 px-4">
        <div className="flex gap-2 pb-2">
          {variants.map((variant) => {
            const stats = activeIntent === "sale" ? variant.saleStats : variant.wantedStats;
            const sampleSize = stats?.sampleSize || 0;
            const isSelected = variant.normalizedKey === selectedKey;
            const hasData = sampleSize > 0;

            return (
              <button
                key={variant.normalizedKey}
                type="button"
                onClick={() => onSelect(variant.normalizedKey)}
                disabled={!hasData}
                className={clsx(
                  "group relative flex flex-col items-center gap-1.5 rounded-xl border px-4 py-3 transition-all duration-200 flex-shrink-0 min-w-[100px]",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950",
                  isSelected && hasData && [
                    "border-brand-500 bg-brand-500/10 shadow-sm"
                  ],
                  !isSelected && hasData && [
                    "border-slate-700 bg-slate-900/40 active:border-slate-600 active:bg-slate-900/60"
                  ],
                  !hasData && [
                    "border-slate-800 bg-slate-900/20 cursor-not-allowed opacity-40"
                  ]
                )}
                aria-label={`選擇 ${getVariantLabel(variant)}`}
                aria-pressed={isSelected}
                aria-disabled={!hasData}
              >
                {/* Selection indicator */}
                {isSelected && hasData && (
                  <div className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-brand-500 shadow-sm">
                    <svg className="h-2.5 w-2.5 text-white" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                    </svg>
                  </div>
                )}

                <div className={clsx(
                  "text-center text-sm font-semibold transition-colors",
                  isSelected && hasData ? "text-brand-300" : "text-white",
                  !hasData && "text-slate-600"
                )}>
                  {getVariantLabel(variant)}
                </div>

                {hasData ? (
                  <div className={clsx(
                    "text-xs font-medium transition-colors",
                    isSelected ? "text-brand-400" : "text-slate-400"
                  )}>
                    {sampleSize} 筆
                  </div>
                ) : (
                  <div className="text-xs text-slate-600">
                    無資料
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Accessibility hint */}
      <div className="sr-only" role="status" aria-live="polite">
        已選擇 {getVariantLabel(variants.find(v => v.normalizedKey === selectedKey) || variants[0])}
      </div>
    </section>
  );
});

/**
 * Extract human-readable label from variant
 */
function getVariantLabel(variant: CapacityVariant | MacVariant): string {
  if ("capacity" in variant && variant.capacity) {
    return `${variant.capacity}GB`;
  }

  if ("ramGb" in variant && "ssdGb" in variant) {
    // Mac variant
    return `${variant.ramGb}GB / ${variant.ssdGb}GB`;
  }

  // Fallback to displayName
  return variant.displayName;
}
