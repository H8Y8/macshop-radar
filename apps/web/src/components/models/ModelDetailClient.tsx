'use client';

import { useState, useEffect, useMemo, useCallback, useRef, memo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import clsx from "clsx";
import type { ListingPreview } from "@/types/listings";
import type { ModelStats, CapacityVariant, MacVariant, ModelWithCapacities, ModelWithMacVariants } from "@/types/model";
import { ChartContainer } from "@/components/charts";
import SimplePriceOverview from "./SimplePriceOverview";
import SimpleTrendChart, { type TrendDataPoint } from "./SimpleTrendChart";
import { CapacitySelector } from "./CapacitySelector";

interface ModelDetailClientProps {
  modelData: ModelWithCapacities | ModelWithMacVariants;
  initialVariant: CapacityVariant | MacVariant;
  initialSaleListings: ListingPreview[];
  initialWantedListings: ListingPreview[];
}

type Intent = "sale" | "wanted";
type TimeRange = 90 | 180 | 365;
type TrendRange = "30d" | "90d" | "180d" | "365d";
type SortField = "time" | "price" | "capacity" | "deviation";
type SortOrder = "asc" | "desc";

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
  modelData,
  initialVariant,
  initialSaleListings,
  initialWantedListings
}: ModelDetailClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const observerTarget = useRef<HTMLDivElement>(null);

  // Capacity/variant selection state
  const [selectedVariant, setSelectedVariant] = useState<CapacityVariant | MacVariant>(initialVariant);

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
  const [nextCursor, setNextCursor] = useState<string | undefined>(
    (activeIntent === "sale" ? initialSaleListings : initialWantedListings).length > 0
      ? (activeIntent === "sale" ? initialSaleListings : initialWantedListings)[
          (activeIntent === "sale" ? initialSaleListings : initialWantedListings).length - 1
        ].postTimeIso
      : undefined
  );

  // Loading state for capacity switching
  const [isSwitchingCapacity, setIsSwitchingCapacity] = useState(false);

  // Sorting state
  const [sortField, setSortField] = useState<SortField>("time");
  const [sortOrder, setSortOrder] = useState<SortOrder>("desc");

  const stats = useMemo(
    () => activeIntent === "sale" ? selectedVariant.saleStats : selectedVariant.wantedStats,
    [activeIntent, selectedVariant]
  );

  // Sort listings based on current sort field and order
  const sortedListings = useMemo(() => {
    const sorted = [...listings];

    sorted.sort((a, b) => {
      let compareValue = 0;

      switch (sortField) {
        case "time":
          compareValue = new Date(a.postTimeIso).getTime() - new Date(b.postTimeIso).getTime();
          break;
        case "price":
          compareValue = a.priceTwd - b.priceTwd;
          break;
        case "capacity":
          compareValue = (a.capacity || 0) - (b.capacity || 0);
          break;
        case "deviation":
          if (!stats) {
            compareValue = 0;
          } else {
            const deviationA = (a.priceTwd - stats.median) / stats.median;
            const deviationB = (b.priceTwd - stats.median) / stats.median;
            compareValue = deviationA - deviationB;
          }
          break;
      }

      return sortOrder === "asc" ? compareValue : -compareValue;
    });

    return sorted;
  }, [listings, sortField, sortOrder, stats]);

  // Handle sort field change
  const handleSortChange = useCallback((field: SortField) => {
    if (sortField === field) {
      // Toggle order if same field
      setSortOrder(prev => prev === "asc" ? "desc" : "asc");
    } else {
      // Set new field with default order
      setSortField(field);
      setSortOrder(field === "time" ? "desc" : "asc");
    }
  }, [sortField]);

  // Update URL when state changes
  const updateURL = useCallback((intent: Intent, range: TimeRange, capacity?: string) => {
    const params = new URLSearchParams();
    params.set("intent", intent);
    params.set("range", range.toString());
    if (capacity) {
      params.set("capacity", capacity);
    }
    router.push(`?${params.toString()}`, { scroll: false });
  }, [router]);

  // Handle capacity/variant selection
  const handleVariantSelect = useCallback((normalizedKey: string) => {
    const newVariant = modelData.variants.find(v => v.normalizedKey === normalizedKey);
    if (!newVariant || newVariant.normalizedKey === selectedVariant.normalizedKey) {
      return;
    }

    // Show loading state
    setIsSwitchingCapacity(true);

    // Update selected variant (this will trigger the useEffect to fetch new listings)
    setSelectedVariant(newVariant);

    // Update URL with new capacity
    updateURL(activeIntent, timeRange, normalizedKey);

    // Note: The useEffect will turn off isSwitchingCapacity after listings are fetched
  }, [modelData.variants, selectedVariant, activeIntent, timeRange, updateURL]);

  // Fetch more listings for infinite scroll
  const fetchMoreListings = useCallback(async () => {
    if (isLoadingMore || !hasMoreListings || !nextCursor) return;

    setIsLoadingMore(true);
    try {
      const currentTimeRange = timeRanges.find(r => r.value === timeRange);
      const cursorParam = nextCursor ? `&cursor=${encodeURIComponent(nextCursor)}` : "";
      const response = await fetch(
        `/api/latest?intent=${activeIntent}&limit=20${cursorParam}&timeframeHours=${currentTimeRange?.hours || 2160}&normalizedKey=${encodeURIComponent(selectedVariant.normalizedKey)}`
      );

      if (!response.ok) {
        throw new Error("Failed to fetch more listings");
      }

      const result = await response.json();
      const newListings = result.listings || [];

      if (newListings.length === 0) {
        setHasMoreListings(false);
        setNextCursor(undefined);
      } else {
        setListings(prev => [...prev, ...newListings]);
        const lastListing = newListings[newListings.length - 1];
        setNextCursor(lastListing?.postTimeIso);

        if (newListings.length < 20) {
          setHasMoreListings(false);
        }
      }
    } catch (error) {
      console.error("Error fetching more listings:", error);
    } finally {
      setIsLoadingMore(false);
    }
  }, [isLoadingMore, hasMoreListings, nextCursor, timeRange, activeIntent, selectedVariant.normalizedKey]);

  // Fetch new listings when intent or time range changes (for current variant)
  useEffect(() => {
    const fetchListingsForCurrentVariant = async () => {
      try {
        const currentTimeRange = timeRanges.find(r => r.value === timeRange);
        const response = await fetch(
          `/api/latest?intent=${activeIntent}&limit=10&timeframeHours=${currentTimeRange?.hours || 2160}&normalizedKey=${encodeURIComponent(selectedVariant.normalizedKey)}`
        );

        if (!response.ok) {
          throw new Error("Failed to fetch listings");
        }

        const result = await response.json();
        const newListings = result.listings || [];
        setListings(newListings);
        setNextCursor(newListings.length > 0 ? newListings[newListings.length - 1].postTimeIso : undefined);
        setHasMoreListings(true);
      } catch (error) {
        console.error("Error fetching listings:", error);
        // Fallback to initial listings if fetch fails
        const fallbackListings = activeIntent === "sale" ? initialSaleListings : initialWantedListings;
        setListings(fallbackListings);
      } finally {
        // Turn off loading state after listings are fetched
        setIsSwitchingCapacity(false);
      }
    };

    fetchListingsForCurrentVariant();
  }, [activeIntent, timeRange, selectedVariant.normalizedKey, initialSaleListings, initialWantedListings]);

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

  // Fetch trend data when intent, time range, or capacity changes
  useEffect(() => {
    const fetchTrendData = async () => {
      setIsTrendLoading(true);
      setTrendError(null);

      try {
        const currentTrendRange = timeRanges.find(r => r.value === timeRange)?.trendRange || "90d";
        const response = await fetch(
          `/api/trend?key=${encodeURIComponent(selectedVariant.normalizedKey)}&intent=${activeIntent}&range=${currentTrendRange}`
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
  }, [selectedVariant.normalizedKey, activeIntent, timeRange]);

  const handleIntentChange = useCallback((newIntent: Intent) => {
    setActiveIntent(newIntent);
    updateURL(newIntent, timeRange, selectedVariant.normalizedKey);
  }, [timeRange, selectedVariant.normalizedKey, updateURL]);

  const handleTimeRangeChange = useCallback((newRange: TimeRange) => {
    setTimeRange(newRange);
    updateURL(activeIntent, newRange, selectedVariant.normalizedKey);
  }, [activeIntent, selectedVariant.normalizedKey, updateURL]);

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
        <section className="rounded-lg border border-slate-800 bg-slate-900 p-8">
          <h1 className="text-4xl font-bold text-white mb-2">{modelData.displayName}</h1>
          <p className="text-sm text-slate-500">
            {modelData.category} · {modelData.variants.length} 個規格選項
          </p>
        </section>

        {/* Capacity Selector */}
        {modelData.variants.length > 1 && (
          <CapacitySelector
            variants={modelData.variants}
            selectedKey={selectedVariant.normalizedKey}
            onSelect={handleVariantSelect}
            activeIntent={activeIntent}
          />
        )}

        {/* Loading overlay for capacity switching */}
        {isSwitchingCapacity && (
          <div className="rounded-lg border border-slate-800 bg-slate-900/40 p-8 text-center">
            <div className="flex items-center justify-center gap-3">
              <div className="h-5 w-5 animate-spin rounded-full border-2 border-slate-600 border-t-brand-400"></div>
              <span className="text-slate-400">切換規格中...</span>
            </div>
          </div>
        )}

        {/* Intent & Time Range Selector */}
        <section className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex gap-2">
            {intents.map((intent) => (
              <button
                key={intent.value}
                type="button"
                className={clsx(
                  "rounded px-6 py-3 text-sm font-semibold transition-colors",
                  activeIntent === intent.value
                    ? "bg-white text-slate-900 shadow-sm"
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
                  "rounded px-4 py-2 text-sm font-medium transition-colors",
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
        {!isSwitchingCapacity && stats ? (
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
        ) : !isSwitchingCapacity ? (
          <div className="rounded-lg border border-slate-800 bg-slate-900/40 p-12 text-center">
            <div className="text-slate-500 text-lg mb-2">目前沒有數據</div>
            <p className="text-sm text-slate-600">
              最近 14 天沒有 {activeIntent === "sale" ? "販售" : "徵求"} 記錄
            </p>
          </div>
        ) : null}

        {/* Trend Chart - New Simplified Design */}
        {!isSwitchingCapacity && (
          <section>
            <div className="mb-4">
              <h2 className="text-2xl font-bold text-white mb-2">價格走勢</h2>
              <p className="text-sm text-slate-400">
                過去 {timeRange} 天的 {activeIntent === "sale" ? "販售" : "徵求"} 價格變化
              </p>
            </div>

            {isTrendLoading ? (
              <div className="rounded-lg border border-slate-800 bg-slate-900/40 p-12 text-center">
                <div className="flex items-center justify-center gap-3">
                  <div className="h-5 w-5 animate-spin rounded-full border-2 border-slate-600 border-t-brand-400"></div>
                  <span className="text-slate-400">載入趨勢資料中...</span>
                </div>
              </div>
            ) : trendError ? (
              <div className="rounded-lg border border-rose-500/20 bg-rose-500/5 p-12 text-center">
                <div className="text-rose-400 text-lg mb-2">載入失敗</div>
                <p className="text-sm text-slate-400 mb-4">{trendError}</p>
                <button
                  onClick={() => {
                    const currentTrendRange = timeRanges.find(r => r.value === timeRange)?.trendRange || "90d";
                    setIsTrendLoading(true);
                    setTrendError(null);
                    fetch(`/api/trend?key=${encodeURIComponent(selectedVariant.normalizedKey)}&intent=${activeIntent}&range=${currentTrendRange}`)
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
              <div className="rounded-lg border border-slate-800 bg-slate-900/40 p-12 text-center">
                <div className="text-slate-500 text-lg mb-2">無趨勢資料</div>
                <p className="text-sm text-slate-600">
                  過去 {timeRange} 天沒有足夠的資料來顯示趨勢
                </p>
              </div>
            )}
          </section>
        )}

        {/* Last Updated Info */}
        {!isSwitchingCapacity && stats && (
          <div className="flex justify-end">
            <div className="text-xs text-slate-500">
              統計更新於 {new Date(stats.updatedAt).toLocaleString("zh-TW")}
            </div>
          </div>
        )}

        {/* Listings Section */}
        {!isSwitchingCapacity && (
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
                <div className="hidden overflow-hidden rounded-lg border border-slate-800 bg-slate-900/40 md:block">
                  <table className="min-w-full divide-y divide-slate-800 text-left">
                    <thead className="bg-slate-900/60 text-xs uppercase tracking-wide text-slate-400">
                      <tr>
                        <SortableHeader
                          field="capacity"
                          label="容量/規格"
                          currentField={sortField}
                          currentOrder={sortOrder}
                          onClick={() => handleSortChange("capacity")}
                          align="left"
                        />
                        <th className="px-4 py-3">顏色</th>
                        <SortableHeader
                          field="price"
                          label="價格"
                          currentField={sortField}
                          currentOrder={sortOrder}
                          onClick={() => handleSortChange("price")}
                          align="right"
                        />
                        <SortableHeader
                          field="deviation"
                          label="價格判斷"
                          currentField={sortField}
                          currentOrder={sortOrder}
                          onClick={() => handleSortChange("deviation")}
                          align="right"
                        />
                        <th className="px-4 py-3">交易方式</th>
                        <SortableHeader
                          field="time"
                          label="發布時間"
                          currentField={sortField}
                          currentOrder={sortOrder}
                          onClick={() => handleSortChange("time")}
                          align="right"
                        />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-900 text-sm">
                      {sortedListings.map((listing, index) => (
                        <ListingRow key={`${activeIntent}-${listing.id}-${index}`} listing={listing} stats={stats} />
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile card view */}
                <div className="space-y-3 md:hidden">
                  {sortedListings.map((listing, index) => (
                    <ListingCard key={`${activeIntent}-${listing.id}-${index}`} listing={listing} stats={stats} />
                  ))}
                </div>
              </>
            ) : (
              <div className="rounded-lg border border-slate-800 bg-slate-900/40 py-12 text-center">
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
        )}
      </main>
    </div>
  );
}

const ListingRow = memo(function ListingRow({ listing, stats }: { listing: ListingPreview; stats: ModelStats | null }) {
  const deviation = useMemo(
    () => stats ? (listing.priceTwd - stats.median) / stats.median : undefined,
    [listing.priceTwd, stats]
  );

  const handleRowClick = useCallback(() => {
    window.open(listing.postUrl, "_blank", "noopener,noreferrer");
  }, [listing.postUrl]);

  return (
    <tr
      onClick={handleRowClick}
      className="cursor-pointer hover:bg-slate-900/80 transition"
    >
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
      className="block rounded border border-slate-800 bg-slate-900/40 p-4 transition hover:border-slate-700 hover:bg-slate-900/60"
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

const SortableHeader = memo(function SortableHeader({
  field,
  label,
  currentField,
  currentOrder,
  onClick,
  align = "left"
}: {
  field: SortField;
  label: string;
  currentField: SortField;
  currentOrder: SortOrder;
  onClick: () => void;
  align?: "left" | "right";
}) {
  const isActive = currentField === field;

  return (
    <th
      className={clsx(
        "px-4 py-3 cursor-pointer select-none hover:bg-slate-800/50 transition",
        align === "right" && "text-right"
      )}
      onClick={onClick}
    >
      <div className={clsx("flex items-center gap-1.5", align === "right" && "justify-end")}>
        <span>{label}</span>
        <div className="flex flex-col">
          <svg
            className={clsx(
              "h-3 w-3 -mb-1 transition",
              isActive && currentOrder === "asc" ? "text-brand-400" : "text-slate-600"
            )}
            fill="currentColor"
            viewBox="0 0 20 20"
          >
            <path d="M5.293 9.707a1 1 0 010-1.414l4-4a1 1 0 011.414 0l4 4a1 1 0 01-1.414 1.414L11 7.414V15a1 1 0 11-2 0V7.414L6.707 9.707a1 1 0 01-1.414 0z" />
          </svg>
          <svg
            className={clsx(
              "h-3 w-3 -mt-1 transition",
              isActive && currentOrder === "desc" ? "text-brand-400" : "text-slate-600"
            )}
            fill="currentColor"
            viewBox="0 0 20 20"
          >
            <path d="M14.707 10.293a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 111.414-1.414L9 12.586V5a1 1 0 012 0v7.586l2.293-2.293a1 1 0 011.414 0z" />
          </svg>
        </div>
      </div>
    </th>
  );
});
