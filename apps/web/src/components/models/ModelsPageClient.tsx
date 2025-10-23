'use client';

import Link from "next/link";
import { useState, useMemo } from "react";
import type { PopularModelByModelSummary } from "@/types/stats";
import type { Category } from "@/types/enums";
import { FilterBar } from "./FilterBar";
import { ProductGrid } from "./ProductGrid";
import { ScrollToTop } from "@/components/home/ScrollToTop";
import { ThemeToggle } from "@/components/ThemeToggle";

export type SortOption = "volume" | "price-asc" | "price-desc" | "name";

interface ModelsPageClientProps {
  allModels: PopularModelByModelSummary[];
}

export function ModelsPageClient({ allModels }: ModelsPageClientProps) {
  const [selectedCategory, setSelectedCategory] = useState<Category | "all">("all");
  const [sortBy, setSortBy] = useState<SortOption>("volume");
  const [searchQuery, setSearchQuery] = useState("");

  // Filter and sort logic
  const filteredAndSortedModels = useMemo(() => {
    let filtered = allModels;

    // Filter by category
    if (selectedCategory !== "all") {
      filtered = filtered.filter((model) => model.category === selectedCategory);
    }

    // Filter by search query
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter((model) =>
        model.displayName.toLowerCase().includes(query) ||
        model.model.toLowerCase().includes(query)
      );
    }

    // Sort
    const sorted = [...filtered];
    switch (sortBy) {
      case "volume":
        sorted.sort((a, b) => b.totalSampleSize - a.totalSampleSize);
        break;
      case "price-asc":
        sorted.sort((a, b) => a.avgMedian - b.avgMedian);
        break;
      case "price-desc":
        sorted.sort((a, b) => b.avgMedian - a.avgMedian);
        break;
      case "name":
        sorted.sort((a, b) => a.displayName.localeCompare(b.displayName, "zh-TW"));
        break;
    }

    return sorted;
  }, [allModels, selectedCategory, sortBy, searchQuery]);

  return (
    <div className="min-h-screen bg-white dark:bg-slate-950">
      <Header />
      <main className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 pb-16 pt-8">
        {/* Page Header */}
        <PageHeader totalCount={allModels.length} filteredCount={filteredAndSortedModels.length} />

        {/* Filter Bar */}
        <FilterBar
          selectedCategory={selectedCategory}
          onCategoryChange={setSelectedCategory}
          sortBy={sortBy}
          onSortChange={setSortBy}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
        />

        {/* Product Grid */}
        <ProductGrid models={filteredAndSortedModels} searchQuery={searchQuery} />
      </main>
      <ScrollToTop />
    </div>
  );
}

function Header() {
  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-xl dark:border-white/5 dark:bg-slate-950/95">
      <div className="mx-auto flex w-full max-w-7xl items-center justify-between px-4 py-4">
        <div className="flex items-center gap-3">
          {/* Logo */}
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-600 shadow-sm">
            <svg className="h-6 w-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
            </svg>
          </div>
          <div>
            <p className="text-lg font-bold text-slate-900 dark:text-white">MacShop Radar</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">PTT MacShop 行情雷達</p>
          </div>
        </div>
        <nav className="flex items-center gap-2 text-sm">
          <Link
            className="rounded border border-slate-200 px-3 py-1.5 text-slate-600 transition-all hover:border-slate-300 hover:text-slate-900 dark:border-slate-700 dark:text-slate-400 dark:hover:border-slate-600 dark:hover:text-slate-200"
            href="/"
          >
            首頁
          </Link>
          <Link
            className="rounded border border-slate-300 bg-slate-100 px-3 py-1.5 text-slate-700 transition-all hover:border-brand-500/50 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-200 dark:hover:border-brand-500/50 dark:hover:bg-slate-800"
            href="/models"
          >
            所有型號
          </Link>
          <ThemeToggle />
        </nav>
      </div>
    </header>
  );
}

function PageHeader({ totalCount, filteredCount }: { totalCount: number; filteredCount: number }) {
  return (
    <section className="space-y-3">
      <div className="inline-flex items-center gap-2 rounded-full border border-brand-500/30 bg-brand-500/10 px-4 py-1.5">
        <svg className="h-4 w-4 text-brand-600 dark:text-brand-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
        </svg>
        <span className="text-xs font-medium uppercase tracking-wider text-brand-600 dark:text-brand-300">
          {totalCount} 個型號
        </span>
      </div>

      <h1 className="text-3xl font-bold leading-tight text-slate-900 sm:text-4xl md:text-5xl dark:text-white">
        所有產品型號
      </h1>

      <p className="max-w-3xl text-sm leading-relaxed text-slate-600 dark:text-slate-400">
        瀏覽所有 Apple 產品的市場行情資訊，包含各型號的價格區間、交易量和趨勢分析。
        {filteredCount < totalCount && (
          <span className="ml-2 font-medium text-brand-600 dark:text-brand-400">
            顯示 {filteredCount} 個結果
          </span>
        )}
      </p>
    </section>
  );
}
