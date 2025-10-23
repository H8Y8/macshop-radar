'use client';

import { memo, useCallback, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { Category, TradeType } from "@/types/enums";
import { formatCapacity } from "@/lib/formatters";

export interface FilterState {
  category?: Category;
  model?: string;
  capacity?: number;
  tradeType?: TradeType;
  timeframeHours?: number;
}

interface FilterPanelProps {
  onFilterChange?: (filters: FilterState) => void;
}

// Static filter options - extracted to constants for better performance
const CATEGORIES: ReadonlyArray<{ value: Category; label: string }> = [
  { value: "iphone", label: "iPhone" },
  { value: "ipad", label: "iPad" },
  { value: "mac", label: "Mac" },
  { value: "watch", label: "Watch" },
  { value: "airpods", label: "AirPods" }
] as const;

const CAPACITIES: ReadonlyArray<number> = [128, 256, 512, 1024, 2048] as const;

const TRADE_TYPES: ReadonlyArray<{ value: NonNullable<TradeType>; label: string }> = [
  { value: "face_to_face", label: "面交" },
  { value: "shipping", label: "郵寄" },
  { value: "both", label: "皆可" }
] as const;

const TIMEFRAMES: ReadonlyArray<{ value: number; label: string }> = [
  { value: 72, label: "72 小時" },
  { value: 168, label: "7 天" },
  { value: 336, label: "14 天" }
] as const;

export function FilterPanel({ onFilterChange }: FilterPanelProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isExpanded, setIsExpanded] = useState(false);

  // Parse current filters from URL
  const currentFilters = useMemo<FilterState>(() => {
    const category = searchParams.get("category") as Category | null;
    const model = searchParams.get("model");
    const capacityStr = searchParams.get("capacity");
    const tradeType = searchParams.get("tradeType") as TradeType | null;
    const timeframeStr = searchParams.get("timeframeHours");

    return {
      category: category || undefined,
      model: model || undefined,
      capacity: capacityStr ? parseInt(capacityStr, 10) : undefined,
      tradeType: tradeType || undefined,
      timeframeHours: timeframeStr ? parseInt(timeframeStr, 10) : 72
    };
  }, [searchParams]);

  // Update URL with new filters
  const updateFilters = useCallback(
    (updates: Partial<FilterState>) => {
      const newFilters = { ...currentFilters, ...updates };

      // Build query string
      const params = new URLSearchParams();

      if (newFilters.category) {
        params.set("category", newFilters.category);
      }

      if (newFilters.model && newFilters.model.trim()) {
        params.set("model", newFilters.model.trim());
      }

      if (newFilters.capacity) {
        params.set("capacity", newFilters.capacity.toString());
      }

      if (newFilters.tradeType) {
        params.set("tradeType", newFilters.tradeType);
      }

      if (newFilters.timeframeHours && newFilters.timeframeHours !== 72) {
        params.set("timeframeHours", newFilters.timeframeHours.toString());
      }

      // Update URL
      const queryString = params.toString();
      const newUrl = queryString ? `?${queryString}` : "/";
      router.push(newUrl as any, { scroll: false });

      // Notify parent component
      if (onFilterChange) {
        onFilterChange(newFilters);
      }
    },
    [currentFilters, router, onFilterChange]
  );

  const handleReset = useCallback(() => {
    router.push("/" as any, { scroll: false });
    if (onFilterChange) {
      onFilterChange({ timeframeHours: 72 });
    }
  }, [router, onFilterChange]);

  const hasActiveFilters = Boolean(
    currentFilters.category ||
    currentFilters.model ||
    currentFilters.capacity ||
    currentFilters.tradeType ||
    (currentFilters.timeframeHours && currentFilters.timeframeHours !== 72)
  );

  return (
    <section className="rounded-lg border border-slate-200 bg-white/80 p-4 shadow-sm dark:border-white/5 dark:bg-slate-900/40">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h2 className="text-sm font-medium text-slate-700 dark:text-slate-300">篩選條件</h2>
          {hasActiveFilters && (
            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-brand-500 text-[10px] font-bold text-white">
              {[currentFilters.category, currentFilters.model, currentFilters.capacity, currentFilters.tradeType, currentFilters.timeframeHours !== 72].filter(Boolean).length}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleReset}
              className="text-xs text-brand-600 transition hover:text-brand-700 dark:text-brand-400 dark:hover:text-brand-300"
            >
              重設
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsExpanded(!isExpanded)}
            className="rounded-lg p-1 text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 md:hidden dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-300"
            aria-label={isExpanded ? "收合篩選器" : "展開篩選器"}
          >
            <svg
              className={`h-5 w-5 transition-transform duration-200 ${isExpanded ? "rotate-180" : ""}`}
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </button>
        </div>
      </div>

      <form className={`mt-3 grid gap-3 text-sm transition-all duration-300 md:grid-cols-5 ${isExpanded ? "grid" : "hidden md:grid"}`}>
        {/* Category filter */}
        <select
          value={currentFilters.category || ""}
          onChange={(e) => updateFilters({ category: e.target.value as Category || undefined })}
          className="rounded border border-slate-300 bg-white px-4 py-2.5 text-slate-700 transition focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          aria-label="產品類別"
        >
          <option value="">類別：全部</option>
          {CATEGORIES.map((cat) => (
            <option key={cat.value} value={cat.value}>
              {cat.label}
            </option>
          ))}
        </select>

        {/* Model filter */}
        <input
          type="text"
          value={currentFilters.model || ""}
          onChange={(e) => updateFilters({ model: e.target.value })}
          placeholder="型號關鍵字"
          className="rounded border border-slate-300 bg-white px-4 py-2.5 text-slate-700 transition placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:placeholder:text-slate-500"
          aria-label="型號搜尋"
        />

        {/* Capacity filter */}
        <select
          value={currentFilters.capacity || ""}
          onChange={(e) => updateFilters({ capacity: e.target.value ? parseInt(e.target.value, 10) : undefined })}
          className="rounded border border-slate-300 bg-white px-4 py-2.5 text-slate-700 transition focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          aria-label="容量選擇"
        >
          <option value="">容量：全部</option>
          {CAPACITIES.map((cap) => (
            <option key={cap} value={cap}>
              {formatCapacity(cap)}
            </option>
          ))}
        </select>

        {/* Trade type filter */}
        <select
          value={currentFilters.tradeType || ""}
          onChange={(e) => updateFilters({ tradeType: e.target.value as TradeType || undefined })}
          className="rounded border border-slate-300 bg-white px-4 py-2.5 text-slate-700 transition focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          aria-label="交易方式"
        >
          <option value="">交易方式：全部</option>
          {TRADE_TYPES.map((type) => (
            <option key={type.value} value={type.value}>
              {type.label}
            </option>
          ))}
        </select>

        {/* Timeframe filter */}
        <select
          value={currentFilters.timeframeHours || 72}
          onChange={(e) => updateFilters({ timeframeHours: parseInt(e.target.value, 10) })}
          className="rounded border border-slate-300 bg-white px-4 py-2.5 text-slate-700 transition focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          aria-label="時間範圍"
        >
          {TIMEFRAMES.map((tf) => (
            <option key={tf.value} value={tf.value}>
              時間窗：{tf.label}
            </option>
          ))}
        </select>
      </form>

      {/* Active filters display */}
      {hasActiveFilters && (
        <div className="mt-3 flex flex-wrap gap-2">
          {currentFilters.category && (
            <FilterBadge
              label={`類別: ${CATEGORIES.find(c => c.value === currentFilters.category)?.label}`}
              onRemove={() => updateFilters({ category: undefined })}
            />
          )}
          {currentFilters.model && (
            <FilterBadge
              label={`型號: ${currentFilters.model}`}
              onRemove={() => updateFilters({ model: undefined })}
            />
          )}
          {currentFilters.capacity && (
            <FilterBadge
              label={`容量: ${formatCapacity(currentFilters.capacity)}`}
              onRemove={() => updateFilters({ capacity: undefined })}
            />
          )}
          {currentFilters.tradeType && (
            <FilterBadge
              label={`交易: ${TRADE_TYPES.find(t => t.value === currentFilters.tradeType)?.label}`}
              onRemove={() => updateFilters({ tradeType: undefined })}
            />
          )}
          {currentFilters.timeframeHours && currentFilters.timeframeHours !== 72 && (
            <FilterBadge
              label={`時間: ${TIMEFRAMES.find(t => t.value === currentFilters.timeframeHours)?.label}`}
              onRemove={() => updateFilters({ timeframeHours: 72 })}
            />
          )}
        </div>
      )}
    </section>
  );
}

// Memoized FilterBadge component to prevent unnecessary re-renders
const FilterBadge = memo(function FilterBadge({
  label,
  onRemove
}: {
  label: string;
  onRemove: () => void;
}) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-100 px-3 py-1 text-xs text-brand-700 dark:bg-brand-500/10 dark:text-brand-300">
      {label}
      <button
        type="button"
        onClick={onRemove}
        className="transition hover:text-brand-900 dark:hover:text-brand-100"
        aria-label={`移除篩選條件：${label}`}
      >
        ×
      </button>
    </span>
  );
});
