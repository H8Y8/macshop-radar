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
      <main className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 pb-16 pt-8">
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
    <section className="rounded-lg border border-slate-200 bg-white p-8 shadow-sm md:p-10 dark:border-slate-800 dark:bg-slate-950">
      <div className="grid gap-6 md:grid-cols-[1fr_auto] md:gap-8">
        <div className="space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full border border-brand-500/30 bg-brand-500/10 px-4 py-1.5">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-400 opacity-75"></span>
              <span className="relative inline-flex h-2 w-2 rounded-full bg-brand-500"></span>
            </span>
            <span className="text-xs font-medium uppercase tracking-wider text-brand-600 dark:text-brand-300">即時更新中</span>
          </div>

          <h1 className="bg-gradient-to-r from-slate-900 via-slate-800 to-slate-700 bg-clip-text text-4xl font-bold leading-tight text-transparent md:text-5xl dark:from-white dark:via-white dark:to-slate-300">
            掌握 Apple 產品
            <br />
            最新行情走勢
          </h1>

          <p className="max-w-xl text-base leading-relaxed text-slate-600 dark:text-slate-300">
            即時追蹤 PTT MacShop 論壇交易資訊，透過 AI 智能解析提供精準的價格統計與市場趨勢分析。
          </p>
        </div>

        {/* Stats cards - responsive grid */}
        <dl className="grid grid-cols-3 gap-3 text-center text-sm md:grid-cols-1 md:gap-4">
          {heroStats.map((stat, index) => (
            <div
              key={stat.label}
              className="rounded-md border border-slate-200 bg-white p-4 shadow-sm transition-colors hover:border-brand-500/50 md:min-w-[160px] dark:border-slate-800 dark:bg-slate-900 dark:hover:border-brand-500/50"
            >
              <dt className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">{stat.label}</dt>
              <dd className="mt-2 text-2xl font-bold text-slate-900 md:text-3xl dark:text-white">{stat.value}</dd>
              <p className="mt-1 text-[10px] text-slate-400 dark:text-slate-500">{stat.help}</p>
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
      <div className="flex items-center justify-between">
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
            className="h-4 w-4 transition-transform group-hover:translate-x-1"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
          </svg>
        </a>
      </div>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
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
      className="group block rounded-lg border border-slate-200 bg-white p-5 shadow-sm transition-colors hover:border-brand-500/50 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950 dark:hover:border-brand-500/50 dark:hover:bg-slate-900"
      style={{ animationDelay: `${index * 50}ms` }}
    >
      {/* Trending indicator for top 3 */}
      {index < 3 && (
        <div className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-brand-500 text-xs font-bold text-white shadow-sm">
          {index + 1}
        </div>
      )}

      <div className="relative">
        <div className="mb-4 flex items-start justify-between">
          <div className="flex-1 pr-2">
            <h3 className="text-base font-bold text-slate-900 transition-colors duration-200 group-hover:text-brand-700 dark:text-white dark:group-hover:text-brand-100">
              {item.displayName}
            </h3>
            <div className="mt-1 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 dark:bg-slate-800">
                <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01" />
                </svg>
                {item.capacityCount} 種容量
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 dark:bg-slate-800">
                <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                </svg>
                {item.totalSampleSize} 筆
              </span>
            </div>
          </div>
        </div>

        <div className="space-y-3">
          {/* Price Range Section */}
          <div className="rounded-md bg-slate-50/80 p-3 transition-all duration-200 group-hover:bg-slate-100/80 dark:bg-slate-900/50 dark:group-hover:bg-slate-900/70">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-600 dark:text-slate-400">價格區間</p>
            <div className="mt-2 flex items-baseline gap-2">
              <p className="text-2xl font-bold text-slate-900 transition-all duration-200 group- group-hover:text-brand-700 dark:text-white dark:group-hover:text-brand-100">
                ${formatCurrency(item.minPrice)}
              </p>
              <span className="text-sm text-slate-500 dark:text-slate-400">-</span>
              <p className="text-2xl font-bold text-slate-900 transition-all duration-200 group- group-hover:text-brand-700 dark:text-white dark:group-hover:text-brand-100">
                ${formatCurrency(item.maxPrice)}
              </p>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              平均中位數 ${formatCurrency(item.avgMedian)}
            </p>
          </div>

          {/* Delta Badge and Action */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span
                className={clsx(
                  "inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold transition-all duration-200 group-",
                  item.delta7 > 0.01
                    ? "bg-emerald-500/20 text-emerald-600 group-hover:bg-emerald-500/30 dark:text-emerald-300"
                    : item.delta7 < -0.01
                      ? "bg-rose-500/20 text-rose-600 group-hover:bg-rose-500/30 dark:text-rose-300"
                      : "bg-slate-200/80 text-slate-600 group-hover:bg-slate-300/80 dark:bg-slate-700/40 dark:text-slate-300 dark:group-hover:bg-slate-700/60"
                )}
              >
                <span className="text-base">
                  {item.delta7 > 0.01 ? "↗" : item.delta7 < -0.01 ? "↘" : "→"}
                </span>
                {item.delta7 > 0 ? "+" : ""}
                {(item.delta7 * 100).toFixed(1)}%
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">7日變化</span>
            </div>

            {/* View all capacities hint */}
            <div className="flex items-center gap-1 text-xs font-medium text-brand-600 opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100 dark:text-brand-400">
              <span>查看詳情</span>
              <svg
                className="h-4 w-4 transition-transform group-hover:translate-x-1"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </div>
          </div>
        </div>
      </div>

    </a>
  );
}
