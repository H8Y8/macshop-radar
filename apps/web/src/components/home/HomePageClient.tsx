'use client';

import clsx from "clsx";
import type { ListingPreview } from "@/types/listings";
import type { PopularModelSummary } from "@/types/stats";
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
  popularModels: PopularModelSummary[];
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
          {/* Enhanced Logo with radar animation */}
          <div className="relative h-10 w-10">
            <div className="absolute inset-0 rounded-2xl bg-gradient-to-br from-brand-400 to-brand-600 opacity-20 blur-md"></div>
            <div className="relative grid h-10 w-10 place-items-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-600 shadow-lg shadow-brand-500/25">
              <svg className="h-6 w-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
              </svg>
            </div>
          </div>
          <div>
            <p className="text-lg font-bold text-slate-900 dark:text-white">MacShop Radar</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">PTT MacShop 行情雷達</p>
          </div>
        </div>
        <nav className="flex items-center gap-2 text-sm">
          <a
            className="rounded-2xl border border-slate-300 bg-slate-100 px-3 py-1.5 text-slate-700 transition-all hover:scale-105 hover:border-brand-500/50 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-200 dark:hover:border-brand-500/50 dark:hover:bg-slate-800"
            href="/"
          >
            首頁
          </a>
          <a
            className="rounded-2xl border border-slate-200 px-3 py-1.5 text-slate-600 transition-all hover:scale-105 hover:border-slate-300 hover:text-slate-900 dark:border-slate-700 dark:text-slate-400 dark:hover:border-slate-600 dark:hover:text-slate-200"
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
    <section className="relative overflow-hidden rounded-3xl border border-slate-200 bg-gradient-to-br from-slate-50 via-white to-slate-50 p-8 shadow-xl md:p-10 dark:border-white/10 dark:from-slate-900 dark:via-slate-900 dark:to-slate-950">
      {/* Background decoration */}
      <div className="absolute right-0 top-0 h-64 w-64 rounded-full bg-brand-500/10 blur-3xl"></div>
      <div className="absolute bottom-0 left-0 h-48 w-48 rounded-full bg-blue-500/10 blur-3xl"></div>

      <div className="relative grid gap-6 md:grid-cols-[1fr_auto] md:gap-8">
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
              className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-white/80 p-4 shadow-md backdrop-blur-sm transition-all duration-300 hover:scale-105 hover:border-brand-500/50 hover:shadow-lg hover:shadow-brand-500/10 md:min-w-[160px] dark:border-white/10 dark:bg-slate-900/60 dark:hover:shadow-brand-500/20"
              style={{ animationDelay: `${index * 100}ms` }}
            >
              <div className="absolute inset-0 bg-gradient-to-br from-brand-500/0 to-brand-500/0 opacity-0 transition-opacity duration-300 group-hover:from-brand-500/10 group-hover:to-transparent group-hover:opacity-100"></div>
              <dt className="relative text-xs uppercase tracking-wide text-slate-500 transition-colors group-hover:text-brand-600 dark:text-slate-400 dark:group-hover:text-brand-300">{stat.label}</dt>
              <dd className="relative mt-2 text-2xl font-bold text-slate-900 transition-all duration-200 group-hover:scale-110 md:text-3xl dark:text-white">{stat.value}</dd>
              <p className="relative mt-1 text-[10px] text-slate-400 dark:text-slate-500">{stat.help}</p>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

function TrendingGrid({ popularModels }: { popularModels: PopularModelSummary[] }) {
  return (
    <section id="trending" aria-labelledby="trending-heading" className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 id="trending-heading" className="text-xl font-semibold text-slate-900 dark:text-white">
            🔥 熱門型號觀測
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">依 14 天中位數與樣本量排序</p>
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
          <a
            key={item.normalizedKey}
            href={`/models/${encodeURIComponent(item.normalizedKey)}`}
            className="group relative block overflow-hidden rounded-3xl border border-slate-200 bg-gradient-to-br from-white to-slate-50 p-5 shadow-md backdrop-blur-sm transition-all duration-300 hover:-translate-y-1 hover:scale-[1.02] hover:border-brand-500/50 hover:shadow-xl hover:shadow-brand-500/10 animate-fadeIn dark:border-white/10 dark:from-slate-900/80 dark:to-slate-900/40 dark:hover:shadow-brand-500/20"
            style={{ animationDelay: `${index * 50}ms` }}
          >
            {/* Hover gradient overlay */}
            <div className="absolute inset-0 rounded-3xl bg-gradient-to-br from-brand-500/0 to-brand-500/0 opacity-0 transition-opacity duration-300 group-hover:from-brand-500/10 group-hover:to-transparent group-hover:opacity-100"></div>

            {/* Trending indicator for top 3 */}
            {index < 3 && (
              <div className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-brand-600 text-xs font-bold text-white shadow-lg shadow-brand-500/30 transition-transform duration-200 group-hover:scale-110">
                {index + 1}
              </div>
            )}

            <div className="relative">
              <div className="mb-4 flex items-start justify-between">
                <div className="flex-1">
                  <h3 className="text-base font-bold text-slate-900 transition-colors duration-200 group-hover:text-brand-700 dark:text-white dark:group-hover:text-brand-100">
                    {item.displayName}
                  </h3>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-500">
                    樣本數 {item.sampleSize}
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                {/* Price Section */}
                <div className="rounded-2xl bg-slate-50/80 p-3 transition-all duration-200 group-hover:bg-slate-100/80 dark:bg-slate-900/50 dark:group-hover:bg-slate-900/70">
                  <p className="text-xs font-medium uppercase tracking-wider text-slate-600 dark:text-slate-400">14 天中位數</p>
                  <p className="mt-1 text-3xl font-bold text-slate-900 transition-all duration-200 group-hover:scale-105 group-hover:text-brand-700 dark:text-white dark:group-hover:text-brand-100">
                    {formatCurrency(item.median)}
                  </p>
                </div>

                {/* Delta Badge */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span
                      className={clsx(
                        "inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold transition-all duration-200 group-hover:scale-105",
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
                    <span className="text-xs text-slate-500">7日變化</span>
                  </div>

                  {/* Arrow indicator */}
                  <svg
                    className="h-5 w-5 text-brand-600 opacity-0 transition-all duration-200 group-hover:translate-x-1 group-hover:opacity-100 dark:text-brand-400"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                </div>
              </div>
            </div>

            {/* Shine effect on hover */}
            <div className="pointer-events-none absolute inset-0 rounded-3xl opacity-0 transition-opacity duration-500 group-hover:opacity-100">
              <div className="absolute inset-0 -translate-x-full animate-[shimmer_2s_ease-in-out] bg-gradient-to-r from-transparent via-white/10 to-transparent group-hover:translate-x-full"></div>
            </div>
          </a>
        ))}
      </div>
    </section>
  );
}
