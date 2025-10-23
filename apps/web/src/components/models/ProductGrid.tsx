'use client';

import Link from "next/link";
import type { PopularModelByModelSummary } from "@/types/stats";

interface ProductGridProps {
  models: PopularModelByModelSummary[];
  searchQuery: string;
}

const formatCurrency = (value: number) => value.toLocaleString("zh-TW");

export function ProductGrid({ models, searchQuery }: ProductGridProps) {
  if (models.length === 0) {
    return <EmptyState searchQuery={searchQuery} />;
  }

  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {models.map((item, index) => (
        <ModelCard key={item.model} item={item} index={index} />
      ))}
    </div>
  );
}

function ModelCard({ item, index }: { item: PopularModelByModelSummary; index: number }) {
  const modelLink = `/models/${encodeURIComponent(item.primaryKey)}`;

  return (
    <Link
      href={modelLink}
      className="group block rounded-lg border border-slate-200 bg-white transition-colors hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950 dark:hover:border-slate-700 dark:hover:bg-slate-900"
    >
      {/* Header: 型號名稱和排名徽章 */}
      <div className="flex items-start justify-between border-b border-slate-100 p-4 dark:border-slate-900">
        <div className="flex items-center gap-3">
          {/* 排名徽章 - 簡化設計 */}
          {index < 3 && (
            <div className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded bg-brand-500 text-xs font-bold text-white">
              {index + 1}
            </div>
          )}
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              {item.displayName}
            </h3>
            <div className="mt-1 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>{item.capacityCount} 容量</span>
              <span>·</span>
              <span>{item.totalSampleSize} 筆</span>
            </div>
          </div>
        </div>
      </div>

      {/* 價格資訊 - 表格式布局 (gap-px 技巧) */}
      <div className="grid grid-cols-3 gap-px overflow-hidden rounded-b-lg bg-slate-100 dark:bg-slate-900">
        <div className="bg-white p-3 text-center dark:bg-slate-950">
          <div className="text-xs text-slate-500 dark:text-slate-400">最低價</div>
          <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
            ${formatCurrency(item.minPrice)}
          </div>
        </div>
        <div className="bg-white p-3 text-center dark:bg-slate-950">
          <div className="text-xs text-slate-500 dark:text-slate-400">中位數</div>
          <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
            ${formatCurrency(item.avgMedian)}
          </div>
        </div>
        <div className="bg-white p-3 text-center dark:bg-slate-950">
          <div className="text-xs text-slate-500 dark:text-slate-400">最高價</div>
          <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
            ${formatCurrency(item.maxPrice)}
          </div>
        </div>
      </div>
    </Link>
  );
}

function EmptyState({ searchQuery }: { searchQuery: string }) {
  return (
    <div className="flex min-h-[400px] flex-col items-center justify-center rounded-lg border-2 border-dashed border-slate-200 bg-slate-50/50 p-12 text-center dark:border-slate-800 dark:bg-slate-900/30">
      <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800">
        <svg className="h-8 w-8 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M12 12h.01M12 12h.01M12 12h.01M12 12h.01M12 12h.01M12 12h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      </div>
      <h3 className="mb-2 text-lg font-semibold text-slate-900 dark:text-white">
        {searchQuery ? "找不到符合的型號" : "沒有可用的產品"}
      </h3>
      <p className="max-w-sm text-sm text-slate-600 dark:text-slate-400">
        {searchQuery ? (
          <>
            找不到包含 <span className="font-medium text-brand-600 dark:text-brand-400">&ldquo;{searchQuery}&rdquo;</span> 的產品型號。
            <br />
            請嘗試其他關鍵字或調整篩選條件。
          </>
        ) : (
          "目前沒有符合篩選條件的產品資料。"
        )}
      </p>
    </div>
  );
}
