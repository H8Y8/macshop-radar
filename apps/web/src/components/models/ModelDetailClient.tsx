'use client';

import { useState, useEffect, useMemo, useCallback, useRef, memo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import clsx from "clsx";
import type { ListingPreview } from "@/types/listings";
import { ChartContainer } from "@/components/charts";
import SimplePriceOverview from "./SimplePriceOverview";
import SimpleTrendChart, { type TrendDataPoint } from "./SimpleTrendChart";

interface ModelStats {
  median: number;
  p25: number;
  p75: number;
  min: number;
  max: number;
  sampleSize: number;
  updatedAt: string;
}

interface ModelDetailClientProps {
  normalizedKey: string;
  modelName: string;
  saleStats: ModelStats | null;
  wantedStats: ModelStats | null;
  initialSaleListings: ListingPreview[];
  initialWantedListings: ListingPreview[];
}

type Intent = "sale" | "wanted";
type TimeRange = 90 | 180 | 365;
type TrendRange = "30d" | "90d" | "180d" | "365d";

const intents: { label: string; value: Intent }[] = [
  { label: "販售行情", value: "sale" },
  { label: "徵求行情", value: "wanted" }
];

const timeRanges: { label: string; value: TimeRange; hours: number; trendRange: TrendRange }[] = [
  { label: "90 天", value: 90, hours: 2160, trendRange: "90d" },
  { label: "180 天", value: 180, hours: 4320, trendRange: "180d" },
  { label: "365 天", value: 365, hours: 8760, trendRange: "365d" }
];

export function ModelDetailClient({
  normalizedKey,
  modelName,
  saleStats,
  wantedStats,
  initialSaleListings,
  initialWantedListings
}: ModelDetailClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const observerTarget = useRef<HTMLDivElement>(null);

  // Initialize state from URL params or defaults
  const [activeIntent, setActiveIntent] = useState<Intent>(
    () => {
      const intentParam = searchParams.get("intent");
      return intentParam === "wanted" ? "wanted" : "sale";
    }
  );

  const [timeRange, setTimeRange] = useState<TimeRange>(
    () => {
      const rangeParam = searchParams.get("range");
      const parsed = parseInt(rangeParam || "90");
      return [90, 180, 365].includes(parsed) ? (parsed as TimeRange) : 90;
    }
  );

  const [trendData, setTrendData] = useState<TrendDataPoint[]>([]);
  const [isTrendLoading, setIsTrendLoading] = useState(false);
  const [trendError, setTrendError] = useState<string | null>(null);

  // Listings state for infinite scroll
  const [listings, setListings] = useState<ListingPreview[]>(
    activeIntent === "sale" ? initialSaleListings : initialWantedListings
  );
  const [hasMoreListings, setHasMoreListings] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [listingsOffset, setListingsOffset] = useState(10); // Initial listings already loaded

  const stats = useMemo(
    () => activeIntent === "sale" ? saleStats : wantedStats,
    [activeIntent, saleStats, wantedStats]
  );

  // Update URL when state changes
  const updateURL = useCallback((intent: Intent, range: TimeRange) => {
    const params = new URLSearchParams();
    params.set("intent", intent);
    params.set("range", range.toString());
    router.push(`?${params.toString()}`, { scroll: false });
  }, [router]);

  // Fetch more listings for infinite scroll
  const fetchMoreListings = useCallback(async () => {
    if (isLoadingMore || !hasMoreListings) return;

    setIsLoadingMore(true);
    try {
      const currentTimeRange = timeRanges.find(r => r.value === timeRange);
      const response = await fetch(
        `/api/latest?intent=${activeIntent}&limit=20&offset=${listingsOffset}&timeframeHours=${currentTimeRange?.hours || 2160}&normalizedKey=${encodeURIComponent(normalizedKey)}`
      );

      if (!response.ok) {
        throw new Error("Failed to fetch more listings");
      }

      const result = await response.json();
      const newListings = result.listings || [];

      if (newListings.length === 0) {
        setHasMoreListings(false);
      } else {
        setListings(prev => [...prev, ...newListings]);
        setListingsOffset(prev => prev + newListings.length);
      }
    } catch (error) {
      console.error("Error fetching more listings:", error);
    } finally {
      setIsLoadingMore(false);
    }
  }, [isLoadingMore, hasMoreListings, listingsOffset, timeRange, activeIntent, normalizedKey]);

  // Reset listings when intent or time range changes
  useEffect(() => {
    const resetListings = activeIntent === "sale" ? initialSaleListings : initialWantedListings;
    setListings(resetListings);
    setListingsOffset(10);
    setHasMoreListings(true);
  }, [activeIntent, timeRange, initialSaleListings, initialWantedListings]);

  // Infinite scroll observer
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && !isLoadingMore && hasMoreListings) {
          fetchMoreListings();
        }
      },
      { threshold: 0.1, rootMargin: "100px" }
    );

    const currentTarget = observerTarget.current;
    if (currentTarget) {
      observer.observe(currentTarget);
    }

    return () => {
      if (currentTarget) {
        observer.unobserve(currentTarget);
      }
    };
  }, [fetchMoreListings, isLoadingMore, hasMoreListings]);

  // Fetch trend data when intent or time range changes
  useEffect(() => {
    const fetchTrendData = async () => {
      setIsTrendLoading(true);
      setTrendError(null);

      try {
        const currentTrendRange = timeRanges.find(r => r.value === timeRange)?.trendRange || "90d";
        const response = await fetch(
          `/api/trend?key=${encodeURIComponent(normalizedKey)}&intent=${activeIntent}&range=${currentTrendRange}`
        );

        if (!response.ok) {
          if (response.status === 404) {
            setTrendData([]);
            return;
          }
          throw new Error(`Failed to fetch trend data: ${response.statusText}`);
        }

        const result = await response.json();
        setTrendData(result.series?.data || []);
      } catch (error) {
        console.error("Error fetching trend data:", error);
        setTrendError(error instanceof Error ? error.message : "載入趨勢資料失敗");
        setTrendData([]);
      } finally {
        setIsTrendLoading(false);
      }
    };

    fetchTrendData();
  }, [normalizedKey, activeIntent, timeRange]);

  const handleIntentChange = useCallback((newIntent: Intent) => {
    setActiveIntent(newIntent);
    updateURL(newIntent, timeRange);
  }, [timeRange, updateURL]);

  const handleTimeRangeChange = useCallback((newRange: TimeRange) => {
    setTimeRange(newRange);
    updateURL(activeIntent, newRange);
  }, [activeIntent, updateURL]);

  return (
    <div className="min-h-screen bg-slate-950">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-white/5 bg-slate-950/90 backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-4">
          <button
            onClick={() => router.push("/")}
            className="flex items-center gap-2 text-slate-400 transition hover:text-white"
          >
            <span>←</span>
            <span>返回首頁</span>
          </button>
          <div className="text-xs text-slate-500">型號詳情</div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl space-y-8 px-4 pb-16 pt-8">
        {/* Model Header */}
        <section className="rounded-3xl border border-white/5 bg-gradient-to-br from-slate-900 to-slate-950 p-8">
          <h1 className="text-4xl font-bold text-white mb-2">{modelName}</h1>
          <p className="text-sm text-slate-500">
            {normalizedKey}
          </p>
        </section>

        {/* Intent & Time Range Selector */}
        <section className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex gap-2">
            {intents.map((intent) => (
              <button
                key={intent.value}
                type="button"
                className={clsx(
                  "rounded-2xl px-6 py-3 text-sm font-semibold transition-all",
                  activeIntent === intent.value
                    ? "bg-white text-slate-900 shadow-lg shadow-white/20"
                    : "border border-slate-700 text-slate-300 hover:border-slate-500 hover:text-white"
                )}
                onClick={() => handleIntentChange(intent.value)}
              >
                {intent.label}
              </button>
            ))}
          </div>

          <div className="flex gap-2">
            {timeRanges.map((range) => (
              <button
                key={range.value}
                type="button"
                className={clsx(
                  "rounded-2xl px-4 py-2 text-sm font-medium transition-all",
                  timeRange === range.value
                    ? "bg-brand-500/20 text-brand-300 ring-1 ring-brand-500/30"
                    : "text-slate-400 hover:text-slate-300 hover:bg-slate-800/50"
                )}
                onClick={() => handleTimeRangeChange(range.value)}
              >
                {range.label}
              </button>
            ))}
          </div>
        </section>

        {/* Price Overview - New Simplified Design */}
        {stats ? (
          <section>
            <SimplePriceOverview
              min={stats.min}
              p25={stats.p25}
              median={stats.median}
              p75={stats.p75}
              max={stats.max}
              sampleSize={stats.sampleSize}
            />
          </section>
        ) : (
          <div className="rounded-3xl border border-slate-800 bg-slate-900/40 p-12 text-center">
            <div className="text-slate-500 text-lg mb-2">目前沒有數據</div>
            <p className="text-sm text-slate-600">
              最近 14 天沒有 {activeIntent === "sale" ? "販售" : "徵求"} 記錄
            </p>
          </div>
        )}

        {/* Trend Chart - New Simplified Design */}
        <section>
          <div className="mb-4">
            <h2 className="text-2xl font-bold text-white mb-2">價格走勢</h2>
            <p className="text-sm text-slate-400">
              過去 {timeRange} 天的 {activeIntent === "sale" ? "販售" : "徵求"} 價格變化
            </p>
          </div>

          {isTrendLoading ? (
            <div className="rounded-3xl border border-slate-800 bg-slate-900/40 p-12 text-center">
              <div className="flex items-center justify-center gap-3">
                <div className="h-5 w-5 animate-spin rounded-full border-2 border-slate-600 border-t-brand-400"></div>
                <span className="text-slate-400">載入趨勢資料中...</span>
              </div>
            </div>
          ) : trendError ? (
            <div className="rounded-3xl border border-rose-500/20 bg-rose-500/5 p-12 text-center">
              <div className="text-rose-400 text-lg mb-2">載入失敗</div>
              <p className="text-sm text-slate-400 mb-4">{trendError}</p>
              <button
                onClick={() => {
                  const currentTrendRange = timeRanges.find(r => r.value === timeRange)?.trendRange || "90d";
                  setIsTrendLoading(true);
                  setTrendError(null);
                  fetch(`/api/trend?key=${encodeURIComponent(normalizedKey)}&intent=${activeIntent}&range=${currentTrendRange}`)
                    .then(res => res.json())
                    .then(result => {
                      setTrendData(result.series?.data || []);
                      setTrendError(null);
                    })
                    .catch(err => setTrendError(err.message))
                    .finally(() => setIsTrendLoading(false));
                }}
                className="inline-flex items-center gap-2 rounded-xl bg-slate-800 px-4 py-2 text-sm font-medium text-slate-300 transition hover:bg-slate-700"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
                重試
              </button>
            </div>
          ) : trendData.length > 0 ? (
            <SimpleTrendChart data={trendData} />
          ) : (
            <div className="rounded-3xl border border-slate-800 bg-slate-900/40 p-12 text-center">
              <div className="text-slate-500 text-lg mb-2">無趨勢資料</div>
              <p className="text-sm text-slate-600">
                過去 {timeRange} 天沒有足夠的資料來顯示趨勢
              </p>
            </div>
          )}
        </section>

        {/* Last Updated Info */}
        {stats && (
          <div className="flex justify-end">
            <div className="text-xs text-slate-500">
              統計更新於 {new Date(stats.updatedAt).toLocaleString("zh-TW")}
            </div>
          </div>
        )}

        {/* Listings Section */}
        <section className="space-y-4">
          <div>
            <h2 className="text-2xl font-bold text-white mb-2">
              最新貼文
            </h2>
            <p className="text-sm text-slate-400">
              過去 {timeRange} 天 · 共 {listings.length} 筆
            </p>
          </div>

          {listings.length > 0 ? (
            <>
              {/* Desktop table view */}
              <div className="hidden overflow-hidden rounded-3xl border border-slate-800 bg-slate-900/40 md:block">
                <table className="min-w-full divide-y divide-slate-800 text-left">
                  <thead className="bg-slate-900/60 text-xs uppercase tracking-wide text-slate-400">
                    <tr>
                      <th className="px-4 py-3">容量/規格</th>
                      <th className="px-4 py-3">顏色</th>
                      <th className="px-4 py-3 text-right">價格</th>
                      <th className="px-4 py-3 text-right">價格判斷</th>
                      <th className="px-4 py-3">交易方式</th>
                      <th className="px-4 py-3 text-right">發布時間</th>
                      <th className="px-4 py-3"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-900 text-sm">
                    {listings.map((listing, index) => (
                      <ListingRow key={`${activeIntent}-${listing.id}-${index}`} listing={listing} stats={stats} />
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile card view */}
              <div className="space-y-3 md:hidden">
                {listings.map((listing, index) => (
                  <ListingCard key={`${activeIntent}-${listing.id}-${index}`} listing={listing} stats={stats} />
                ))}
              </div>
            </>
          ) : (
            <div className="rounded-3xl border border-slate-800 bg-slate-900/40 py-12 text-center">
              <p className="text-slate-400">過去 {timeRange} 天沒有符合的貼文</p>
            </div>
          )}

          {/* Infinite scroll loading indicator */}
          {listings.length > 0 && hasMoreListings && (
            <div ref={observerTarget} className="flex justify-center py-8">
              {isLoadingMore && (
                <div className="flex items-center gap-2 text-sm text-slate-400">
                  <div className="h-4 w-4 animate-spin rounded-full border-2 border-slate-600 border-t-brand-400"></div>
                  <span>載入更多...</span>
                </div>
              )}
            </div>
          )}

          {/* End of results message */}
          {listings.length > 0 && !hasMoreListings && (
            <div className="py-8 text-center text-sm text-slate-500">
              已顯示所有結果（共 {listings.length} 筆）
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

const ListingRow = memo(function ListingRow({ listing, stats }: { listing: ListingPreview; stats: ModelStats | null }) {
  const deviation = useMemo(
    () => stats ? (listing.priceTwd - stats.median) / stats.median : undefined,
    [listing.priceTwd, stats]
  );

  return (
    <tr className="hover:bg-slate-900/80 transition">
      <td className="px-4 py-3 text-slate-300">
        {listing.capacity ? `${listing.capacity}GB` : "—"}
      </td>
      <td className="px-4 py-3 text-slate-300">
        {listing.color.series || listing.color.raw || "—"}
      </td>
      <td className="px-4 py-3 text-right font-semibold text-white">
        {formatCurrency(listing.priceTwd)}
      </td>
      <td className="px-4 py-3 text-right">
        <DeviationBadge deviation={deviation} />
      </td>
      <td className="px-4 py-3 text-slate-300">{tradeTypeLabel(listing.tradeType)}</td>
      <td className="px-4 py-3 text-right text-slate-300">
        {formatPostTime(listing.postTimeIso)}
      </td>
      <td className="px-4 py-3">
        <a
          href={listing.postUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-brand-400 hover:text-brand-300 transition text-sm font-medium"
        >
          查看
        </a>
      </td>
    </tr>
  );
});

const ListingCard = memo(function ListingCard({ listing, stats }: { listing: ListingPreview; stats: ModelStats | null }) {
  const deviation = useMemo(
    () => stats ? (listing.priceTwd - stats.median) / stats.median : undefined,
    [listing.priceTwd, stats]
  );

  return (
    <a
      href={listing.postUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="block rounded-2xl border border-slate-800 bg-slate-900/40 p-4 transition hover:border-slate-700 hover:bg-slate-900/60"
    >
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="flex-1 space-y-1">
          <div className="text-sm text-slate-400">
            {listing.capacity ? `${listing.capacity}GB` : "—"}
            {" · "}
            {listing.color.series || listing.color.raw || "—"}
          </div>
        </div>
        <div className="text-right">
          <div className="text-lg font-semibold text-white">{formatCurrency(listing.priceTwd)}</div>
        </div>
      </div>

      <div className="flex items-center justify-between text-xs">
        <div className="flex gap-2">
          <span className="rounded-full bg-slate-800 px-2 py-1 text-slate-300">
            {tradeTypeLabel(listing.tradeType)}
          </span>
          <DeviationBadge deviation={deviation} />
        </div>
        <time className="text-slate-500">{formatPostTime(listing.postTimeIso)}</time>
      </div>
    </a>
  );
});

const DeviationBadge = memo(function DeviationBadge({ deviation }: { deviation?: number }) {
  if (typeof deviation !== "number") {
    return <span className="text-slate-400">--</span>;
  }

  const pct = (deviation * 100).toFixed(1);
  const label = deviation <= -0.05 ? "便宜" : deviation >= 0.05 ? "偏貴" : "合理";
  const colorClass =
    deviation <= -0.05
      ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
      : deviation >= 0.05
        ? "bg-rose-500/10 text-rose-400 border border-rose-500/20"
        : "bg-blue-500/10 text-blue-400 border border-blue-500/20";

  return (
    <span className={clsx("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold", colorClass)}>
      {label}
      <span className="opacity-75">
        {deviation > 0 ? "+" : ""}
        {pct}%
      </span>
    </span>
  );
});

const formatCurrency = (value: number) => value.toLocaleString("zh-TW");

const tradeTypeLabel = (tradeType: ListingPreview["tradeType"]) => {
  switch (tradeType) {
    case "face_to_face":
      return "面交";
    case "shipping":
      return "郵寄";
    case "both":
      return "皆可";
    default:
      return "—";
  }
};

const formatPostTime = (isoString: string) => {
  const date = new Date(isoString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays === 0) {
    return "今天";
  } else if (diffDays === 1) {
    return "昨天";
  } else if (diffDays < 7) {
    return `${diffDays} 天前`;
  } else {
    return date.toLocaleDateString("zh-TW", { month: "2-digit", day: "2-digit" });
  }
};
