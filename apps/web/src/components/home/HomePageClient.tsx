'use client';

import clsx from "clsx";
import type { ListingPreview } from "@/types/listings";
import type { PopularModelByModelSummary } from "@/types/stats";
import { ClientWrapper } from "./ClientWrapper";
import { ScrollToTop } from "./ScrollToTop";
import { ThemeToggle } from "@/components/ThemeToggle";

interface HeroStat {
  label: string;
  value: string | number;
  help: string;
}

const formatCurrency = (value: number) => value.toLocaleString("zh-TW");

interface HomePageClientProps {
  heroStats: HeroStat[];
  saleLatest: ListingPreview[];
  wantedLatest: ListingPreview[];
  saleCursor?: string;
  wantedCursor?: string;
  popularModels: PopularModelByModelSummary[];
}

export function HomePageClient({
  heroStats,
  saleLatest,
  wantedLatest,
  saleCursor,
  wantedCursor,
  popularModels
}: HomePageClientProps) {
  return (
    <div className="min-h-screen bg-white dark:bg-slate-950">
      <Header />
      <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 pb-16 pt-8">
        <Hero heroStats={heroStats} />
        <TrendingGrid popularModels={popularModels} />
        <ClientWrapper
          saleLatest={saleLatest}
          wantedLatest={wantedLatest}
          saleCursor={saleCursor}
          wantedCursor={wantedCursor}
        />
      </main>
      <ScrollToTop />
    </div>
  );
}

function Header() {
  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-xl dark:border-white/5 dark:bg-slate-950/95">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-4">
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
          <a
            className="rounded border border-slate-300 bg-slate-100 px-3 py-1.5 text-slate-700 transition-all hover:border-brand-500/50 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-200 dark:hover:border-brand-500/50 dark:hover:bg-slate-800"
            href="/"
          >
            首頁
          </a>
          <a
            className="rounded border border-slate-200 px-3 py-1.5 text-slate-600 transition-all hover:border-slate-300 hover:text-slate-900 dark:border-slate-700 dark:text-slate-400 dark:hover:border-slate-600 dark:hover:text-slate-200"
            href="#trending"
          >
            熱門型號
          </a>
          <ThemeToggle />
        </nav>
      </div>
    </header>
  );
}

function Hero({ heroStats }: { heroStats: HeroStat[] }) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-950">
      <div className="space-y-6">
        {/* Header Section */}
        <div className="space-y-3">
          <div className="inline-flex items-center gap-2 rounded-full border border-brand-500/30 bg-brand-500/10 px-4 py-1.5">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-400 opacity-75"></span>
              <span className="relative inline-flex h-2 w-2 rounded-full bg-brand-500"></span>
            </span>
            <span className="text-xs font-medium uppercase tracking-wider text-brand-600 dark:text-brand-300">即時更新中</span>
          </div>

          <h1 className="bg-gradient-to-r from-slate-900 via-slate-800 to-slate-700 bg-clip-text text-3xl font-bold leading-tight text-transparent sm:text-4xl md:text-5xl dark:from-white dark:via-white dark:to-slate-300">
            掌握 Apple 產品最新行情走勢
          </h1>

          <p className="max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            即時追蹤 PTT MacShop 論壇交易資訊，透過 AI 智能解析提供精準的價格統計與市場趨勢分析。
          </p>
        </div>

        {/* Stats Table - Responsive */}
        <dl className="grid grid-cols-1 divide-y divide-slate-200 overflow-hidden rounded-md border border-slate-200 bg-slate-50/50 sm:grid-cols-3 sm:divide-x sm:divide-y-0 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900/30">
          {heroStats.map((stat) => (
            <div
              key={stat.label}
              className="p-4 text-center transition-colors hover:bg-slate-100/50 dark:hover:bg-slate-800/30"
            >
              <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">{stat.label}</dt>
              <dd className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-white">{stat.value}</dd>
              <p className="mt-0.5 text-xs text-slate-400 dark:text-slate-500">{stat.help}</p>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

function TrendingGrid({ popularModels }: { popularModels: PopularModelByModelSummary[] }) {
  return (
    <section id="trending" aria-labelledby="trending-heading" className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 id="trending-heading" className="text-xl font-semibold text-slate-900 dark:text-white">
            🔥 熱門型號觀測
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">依 14 天交易量排序，顯示所有容量價格區間</p>
        </div>
        <a
          className="group flex items-center gap-1 text-sm font-medium text-brand-600 transition hover:text-brand-700 dark:text-brand-400 dark:hover:text-brand-300"
          href="#trending"
        >
          查看全部
          <svg
            className="h-4 w-4"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
          </svg>
        </a>
      </div>
      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {popularModels.map((item, index) => (
          <ModelCard key={item.model} item={item} index={index} />
        ))}
      </div>
    </section>
  );
}

function ModelCard({ item, index }: { item: PopularModelByModelSummary; index: number }) {
  // Link to the most popular normalized key for this model
  const modelLink = `/models/${encodeURIComponent(item.primaryKey)}`;

  return (
    <a
      href={modelLink}
      className="group block overflow-hidden rounded-lg border-2 border-slate-200 bg-white shadow-md transition-all hover:border-brand-500 hover:shadow-lg dark:border-slate-700 dark:bg-slate-950 dark:hover:border-brand-500"
      style={{ animationDelay: `${index * 50}ms` }}
    >
      {/* Trending indicator for top 3 */}
      {index < 3 && (
        <div className="absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-brand-500 text-xs font-bold text-white shadow-lg ring-2 ring-white dark:ring-slate-950">
          {index + 1}
        </div>
      )}

      {/* Header with title and metadata */}
      <div className="border-b-2 border-slate-200 bg-slate-50/50 p-4 transition-colors group-hover:bg-slate-100/70 dark:border-slate-700 dark:bg-slate-900/30 dark:group-hover:bg-slate-800/40">
        <h3 className="text-base font-bold text-slate-900 transition-colors group-hover:text-brand-700 dark:text-white dark:group-hover:text-brand-400">
          {item.displayName}
        </h3>
        <div className="mt-2 flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
          <span className="flex items-center gap-1">
            <span>{item.capacityCount} 種容量</span>
          </span>
          <span>·</span>
          <span className="flex items-center gap-1">
            <span>{item.totalSampleSize} 筆交易</span>
          </span>
        </div>
      </div>

      {/* Data Grid with gap-px */}
      <div className="grid grid-cols-2 gap-px bg-slate-300 dark:bg-slate-700">
        {/* Price Range */}
        <div className="bg-white p-3 dark:bg-slate-950">
          <div className="text-xs text-slate-500 dark:text-slate-400">價格區間</div>
          <div className="mt-1 flex items-baseline gap-1 text-lg font-bold text-slate-900 dark:text-white">
            <span>${formatCurrency(item.minPrice)}</span>
            <span className="text-xs text-slate-400">-</span>
            <span>${formatCurrency(item.maxPrice)}</span>
          </div>
          <div className="mt-0.5 text-xs text-slate-400 dark:text-slate-500">
            平均 ${formatCurrency(item.avgMedian)}
          </div>
        </div>

        {/* 7-day Change */}
        <div className="bg-white p-3 dark:bg-slate-950">
          <div className="text-xs text-slate-500 dark:text-slate-400">7日變化</div>
          {Math.abs(item.delta7) < 0.001 ? (
            <div className="mt-1 flex flex-col gap-0.5">
              <span className="text-lg font-bold text-slate-400 dark:text-slate-500">--</span>
              <span className="text-xs text-slate-400 dark:text-slate-500">數據累積中</span>
            </div>
          ) : (
            <div
              className={clsx(
                "mt-1 flex items-baseline gap-1 text-lg font-bold",
                item.delta7 > 0.01
                  ? "text-emerald-600 dark:text-emerald-400"
                  : item.delta7 < -0.01
                    ? "text-rose-600 dark:text-rose-400"
                    : "text-slate-600 dark:text-slate-400"
              )}
            >
              <span className="text-base">
                {item.delta7 > 0.01 ? "↗" : item.delta7 < -0.01 ? "↘" : "→"}
              </span>
              <span>
                {item.delta7 > 0 ? "+" : ""}
                {(item.delta7 * 100).toFixed(1)}%
              </span>
            </div>
          )}
          <div className="mt-0.5 flex items-center justify-between">
            <span className="text-xs text-slate-400 dark:text-slate-500">趨勢分析</span>
            <span className="text-xs font-medium text-brand-600 opacity-0 transition-opacity group-hover:opacity-100 dark:text-brand-400">
              查看 →
            </span>
          </div>
        </div>
      </div>
    </a>
  );
}
