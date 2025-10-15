'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import clsx from "clsx";
import type { ListingPreview } from "@/types/listings";
import type { PostIntent, Category, TradeType } from "@/types/enums";
import { EmptyListingsState } from "@/components/ui/EmptyState";
import { InlineErrorState, APIErrorState } from "@/components/ui/ErrorState";
import { Skeleton } from "@/components/ui/Skeleton";
import { Toast, ToastContainer } from "@/components/ui/Toast";
import { useToast } from "@/hooks/useToast";

interface ListingsSectionProps {
  initialSaleListings: ListingPreview[];
  initialWantedListings: ListingPreview[];
  initialSaleCursor?: string;
  initialWantedCursor?: string;
}

type Intent = "sale" | "wanted";

interface FilterParams {
  category?: Category;
  model?: string;
  capacity?: number;
  tradeType?: TradeType;
  timeframeHours?: number;
}

const intents: { label: string; value: Intent }[] = [
  { label: "販售行情", value: "sale" },
  { label: "徵求行情", value: "wanted" }
];

const MAX_ITEMS = 200;
const LOADING_SKELETON_COUNT = 3;

export function ListingsSection({
  initialSaleListings,
  initialWantedListings,
  initialSaleCursor,
  initialWantedCursor
}: ListingsSectionProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toasts, success, error: showError, info } = useToast();

  const [activeIntent, setActiveIntent] = useState<Intent>("sale");
  const [saleListings, setSaleListings] = useState<ListingPreview[]>(initialSaleListings);
  const [wantedListings, setWantedListings] = useState<ListingPreview[]>(initialWantedListings);
  const [saleCursor, setSaleCursor] = useState<string | undefined>(initialSaleCursor);
  const [wantedCursor, setWantedCursor] = useState<string | undefined>(initialWantedCursor);
  const [isLoading, setIsLoading] = useState(false);
  const [isRefetching, setIsRefetching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorStatusCode, setErrorStatusCode] = useState<number | undefined>(undefined);
  const [retryCount, setRetryCount] = useState(0);

  const observerRef = useRef<IntersectionObserver | null>(null);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const previousFilters = useRef<string>("");

  // Parse current filters from URL
  const currentFilters: FilterParams = useMemo(() => ({
    category: (searchParams.get("category") as Category) || undefined,
    model: searchParams.get("model") || undefined,
    capacity: searchParams.get("capacity") ? parseInt(searchParams.get("capacity")!, 10) : undefined,
    tradeType: (searchParams.get("tradeType") as TradeType) || undefined,
    timeframeHours: searchParams.get("timeframeHours") ? parseInt(searchParams.get("timeframeHours")!, 10) : 72
  }), [searchParams]);

  const listings = activeIntent === "sale" ? saleListings : wantedListings;
  const cursor = activeIntent === "sale" ? saleCursor : wantedCursor;
  const hasMore = Boolean(cursor) && listings.length < MAX_ITEMS;

  // Check if any filters are active
  const hasActiveFilters = Boolean(
    currentFilters.category ||
    currentFilters.model ||
    currentFilters.capacity ||
    currentFilters.tradeType ||
    (currentFilters.timeframeHours && currentFilters.timeframeHours !== 72)
  );

  // Build query string from filters
  const buildQueryString = useCallback((intent: Intent, filters: FilterParams, cursor?: string, limit = 20) => {
    const params = new URLSearchParams();
    params.set("intent", intent);
    params.set("limit", limit.toString());

    if (cursor) {
      params.set("cursor", cursor);
    }

    if (filters.category) {
      params.set("category", filters.category);
    }

    if (filters.model) {
      params.set("model", filters.model);
    }

    if (filters.capacity) {
      params.set("capacity", filters.capacity.toString());
    }

    if (filters.tradeType) {
      params.set("tradeType", filters.tradeType);
    }

    if (filters.timeframeHours) {
      params.set("timeframeHours", filters.timeframeHours.toString());
    }

    return params.toString();
  }, []);

  // Clear all filters
  const handleClearFilters = useCallback(() => {
    router.push('/', { scroll: false });
    info('已清除所有篩選條件');
  }, [router, info]);

  // Refetch listings when filters change
  const refetchListings = useCallback(async () => {
    setIsRefetching(true);
    setError(null);
    setErrorStatusCode(undefined);

    try {
      const queryString = buildQueryString(activeIntent, currentFilters, undefined, 20);
      const response = await fetch(`/api/latest?${queryString}`);

      if (!response.ok) {
        setErrorStatusCode(response.status);
        throw new Error(`載入失敗: ${response.status}`);
      }

      const data = await response.json();

      if (activeIntent === "sale") {
        setSaleListings(data.listings);
        setSaleCursor(data.nextCursor);
      } else {
        setWantedListings(data.listings);
        setWantedCursor(data.nextCursor);
      }

      setRetryCount(0);

      // Show success toast
      const filterCount = [
        currentFilters.category,
        currentFilters.model,
        currentFilters.capacity,
        currentFilters.tradeType,
      ].filter(Boolean).length;

      if (filterCount > 0) {
        success(`已套用 ${filterCount} 個篩選條件，找到 ${data.listings.length} 筆資料`, {
          duration: 3000
        });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "載入失敗";
      setError(message);
      showError(message, {
        duration: 5000,
        action: {
          label: '重試',
          onClick: () => refetchListings()
        }
      });
      console.error("Failed to refetch listings:", err);
    } finally {
      setIsRefetching(false);
    }
  }, [activeIntent, currentFilters, buildQueryString, success, showError]);

  const loadMore = useCallback(async () => {
    if (isLoading || !cursor || listings.length >= MAX_ITEMS) return;

    setIsLoading(true);
    setError(null);
    setErrorStatusCode(undefined);

    try {
      const queryString = buildQueryString(activeIntent, currentFilters, cursor, 20);
      const response = await fetch(`/api/latest?${queryString}`);

      if (!response.ok) {
        setErrorStatusCode(response.status);
        throw new Error(`載入失敗: ${response.status}`);
      }

      const data = await response.json();

      if (activeIntent === "sale") {
        setSaleListings((prev) => [...prev, ...data.listings]);
        setSaleCursor(data.nextCursor);
      } else {
        setWantedListings((prev) => [...prev, ...data.listings]);
        setWantedCursor(data.nextCursor);
      }

      setRetryCount(0);

      // Show info toast for load more
      info(`已載入更多資料，目前共 ${listings.length + data.listings.length} 筆`, {
        duration: 2000
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "載入失敗";
      setError(message);
      console.error("Failed to load more listings:", err);
    } finally {
      setIsLoading(false);
    }
  }, [activeIntent, cursor, isLoading, listings.length, currentFilters, buildQueryString, info]);

  const handleRetry = useCallback(() => {
    setRetryCount((prev) => prev + 1);
    loadMore();
  }, [loadMore]);

  // Detect filter changes and refetch
  useEffect(() => {
    const filtersString = JSON.stringify(currentFilters);

    if (previousFilters.current && previousFilters.current !== filtersString) {
      refetchListings();
    }

    previousFilters.current = filtersString;
  }, [currentFilters, refetchListings]);

  // Set up intersection observer for infinite scroll
  useEffect(() => {
    if (observerRef.current) {
      observerRef.current.disconnect();
    }

    observerRef.current = new IntersectionObserver(
      (entries) => {
        const [entry] = entries;
        if (entry?.isIntersecting && hasMore && !isLoading) {
          loadMore();
        }
      },
      { rootMargin: "200px" }
    );

    const currentRef = loadMoreRef.current;
    if (currentRef) {
      observerRef.current.observe(currentRef);
    }

    return () => {
      if (observerRef.current) {
        observerRef.current.disconnect();
      }
    };
  }, [hasMore, isLoading, loadMore]);

  // Get timeframe label
  const timeframeLabel = currentFilters.timeframeHours === 168
    ? "7 天"
    : currentFilters.timeframeHours === 336
      ? "14 天"
      : "72 小時";

  return (
    <>
      <section aria-labelledby="latest-heading" className="space-y-4">
        {/* Refetching indicator */}
        {isRefetching && (
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-brand-500/30 bg-brand-100/80 px-4 py-3 text-center text-sm text-brand-700 animate-fadeIn dark:bg-brand-950/20 dark:text-brand-300">
            <svg className="h-4 w-4 animate-spin" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
            正在更新篩選結果...
          </div>
        )}

        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 id="latest-heading" className="text-xl font-semibold text-slate-900 dark:text-white">
              📋 最新貼文列表
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              過去 {timeframeLabel} · 共 <span className="font-semibold text-brand-600 dark:text-brand-400">{listings.length}</span> 筆
              {listings.length >= MAX_ITEMS && ` (已達上限)`}
              {isRefetching && ` · 更新中...`}
            </p>
          </div>
          <div className="flex gap-2">
            {intents.map((intent) => (
              <button
                key={intent.value}
                type="button"
                className={clsx(
                  "rounded-2xl px-5 py-2.5 text-sm font-semibold transition-all duration-200",
                  activeIntent === intent.value
                    ? "bg-gradient-to-r from-brand-500 to-brand-600 text-white shadow-lg shadow-brand-500/30 scale-105"
                    : "border border-slate-300 bg-slate-100/80 text-slate-700 hover:border-brand-500/50 hover:bg-slate-50 hover:scale-105 dark:border-slate-700 dark:bg-slate-900/40 dark:text-slate-300 dark:hover:bg-slate-800"
                )}
                onClick={() => setActiveIntent(intent.value)}
              >
                {intent.label}
              </button>
            ))}
          </div>
        </div>

        {/* Desktop table view */}
        <div className="hidden overflow-hidden rounded-3xl border border-slate-200 bg-white/80 shadow-md backdrop-blur-sm md:block dark:border-white/10 dark:bg-slate-900/60">
          <table className="min-w-full divide-y divide-slate-200 text-left dark:divide-slate-800">
            <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-600 dark:bg-slate-900/80 dark:text-slate-400">
              <tr>
                <th className="px-5 py-4 font-semibold">型號</th>
                <th className="px-5 py-4 font-semibold">容量 / 規格</th>
                <th className="px-5 py-4 text-right font-semibold">價格</th>
                <th className="px-5 py-4 text-right font-semibold">參考中位數</th>
                <th className="px-5 py-4 text-right font-semibold">偏差</th>
                <th className="px-5 py-4 font-semibold">交易方式</th>
                <th className="px-5 py-4 text-right font-semibold">發布時間</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm dark:divide-slate-800/50">
              {listings.map((row, index) => (
                <ListingRowDesktop key={`${activeIntent}-${row.id}-${index}`} listing={row} />
              ))}
              {isLoading &&
                Array.from({ length: LOADING_SKELETON_COUNT }).map((_, i) => (
                  <ListingSkeletonDesktop key={`skeleton-${i}`} />
                ))}
            </tbody>
          </table>
        </div>

        {/* Mobile card view */}
        <div className="space-y-3 md:hidden">
          {listings.map((listing, index) => (
            <ListingCardMobile key={`${activeIntent}-${listing.id}-${index}`} listing={listing} />
          ))}

          {isLoading &&
            Array.from({ length: LOADING_SKELETON_COUNT }).map((_, i) => (
              <ListingSkeletonMobile key={i} />
            ))}
        </div>

        {/* Intersection observer trigger */}
        {hasMore && <div ref={loadMoreRef} className="h-4" />}

        {/* Error state with retry */}
        {error && !isRefetching && (
          <InlineErrorState
            message={error}
            onRetry={retryCount < 3 ? handleRetry : undefined}
            retryCount={retryCount}
          />
        )}

        {/* End message */}
        {!hasMore && listings.length > 0 && !isLoading && (
          <div className="py-8 text-center text-sm text-slate-500">
            {listings.length >= MAX_ITEMS
              ? `已顯示最多 ${MAX_ITEMS} 筆資料`
              : "已顯示所有貼文"}
          </div>
        )}

        {/* Empty state */}
        {listings.length === 0 && !isLoading && !isRefetching && (
          <EmptyListingsState
            onClearFilters={hasActiveFilters ? handleClearFilters : undefined}
          />
        )}
      </section>

      {/* Toast Container */}
      <ToastContainer>
        {toasts.map((toast) => (
          <Toast key={toast.id} {...toast} />
        ))}
      </ToastContainer>
    </>
  );
}

function ListingRowDesktop({ listing }: { listing: ListingPreview }) {
  const deviation =
    typeof listing.referenceMedian === "number"
      ? (listing.priceTwd - listing.referenceMedian) / listing.referenceMedian
      : undefined;

  const hasIncompleteData = !listing.model || !listing.normalizedKey;

  const handleClick = () => {
    window.open(listing.postUrl, '_blank', 'noopener,noreferrer');
  };

  return (
    <tr
      onClick={handleClick}
      className="group cursor-pointer transition-all duration-200 hover:bg-slate-50 animate-fadeIn dark:hover:bg-slate-800/40"
    >
      <td className="px-5 py-4 font-medium">
        <div className="space-y-1">
          <div className={clsx(
            "transition-colors duration-200",
            hasIncompleteData ? "text-slate-400 dark:text-slate-500" : "text-slate-900 group-hover:text-brand-700 dark:text-white dark:group-hover:text-brand-100"
          )}>
            {listing.model || "—"}
            {hasIncompleteData && (
              <span className="ml-2 inline-flex items-center rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-600 dark:text-amber-400">
                資料不齊
              </span>
            )}
          </div>
          <div className="text-xs text-slate-500">
            {listing.color.series ?? listing.color.raw ?? "—"}
          </div>
        </div>
      </td>
      <td className="px-5 py-4 text-slate-600 dark:text-slate-300">
        {listing.capacity ? `${listing.capacity}${listing.category === "iphone" ? "GB" : ""}` : "—"}
      </td>
      <td className="px-5 py-4 text-right font-semibold text-slate-900 transition-transform duration-200 group-hover:scale-105 dark:text-white">
        {formatCurrency(listing.priceTwd)}
      </td>
      <td className="px-5 py-4 text-right text-slate-500 dark:text-slate-400">
        {typeof listing.referenceMedian === "number" ? formatCurrency(listing.referenceMedian) : "--"}
      </td>
      <td className="px-5 py-4 text-right text-sm font-semibold">
        <DeviationBadge deviation={deviation} />
      </td>
      <td className="px-5 py-4 text-slate-600 dark:text-slate-300">{tradeTypeLabel(listing.tradeType)}</td>
      <td className="px-5 py-4 text-right text-slate-500 dark:text-slate-400">{formatPostTime(listing.postTimeIso)}</td>
    </tr>
  );
}

function ListingCardMobile({ listing }: { listing: ListingPreview }) {
  const deviation =
    typeof listing.referenceMedian === "number"
      ? (listing.priceTwd - listing.referenceMedian) / listing.referenceMedian
      : undefined;

  const hasIncompleteData = !listing.model || !listing.normalizedKey;

  return (
    <a
      href={listing.postUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="block rounded-2xl border border-slate-200 bg-white/80 p-4 shadow-sm backdrop-blur-sm transition-all duration-200 hover:scale-[1.01] hover:border-brand-500/50 hover:bg-white hover:shadow-lg hover:shadow-brand-500/10 animate-fadeIn dark:border-white/10 dark:bg-slate-900/60 dark:hover:bg-slate-900/80"
    >
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="flex-1 space-y-1">
          <h3 className={clsx("font-medium transition-colors", hasIncompleteData ? "text-slate-400 dark:text-slate-500" : "text-slate-900 dark:text-white")}>
            {listing.model || "—"}
            {hasIncompleteData && (
              <span className="ml-2 inline-flex items-center rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-600 dark:text-amber-400">
                資料不齊
              </span>
            )}
          </h3>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {listing.color.series ?? listing.color.raw ?? "—"}
            {listing.capacity && ` · ${listing.capacity}${listing.category === "iphone" ? "GB" : ""}`}
          </p>
        </div>
        <div className="text-right">
          <div className="text-lg font-semibold text-slate-900 dark:text-white">{formatCurrency(listing.priceTwd)}</div>
          {typeof listing.referenceMedian === "number" && (
            <div className="text-xs text-slate-500">
              中位數 {formatCurrency(listing.referenceMedian)}
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between text-xs">
        <div className="flex gap-2">
          <span className="rounded-full bg-slate-100 px-2 py-1 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            {tradeTypeLabel(listing.tradeType)}
          </span>
          <DeviationBadge deviation={deviation} />
        </div>
        <time className="text-slate-500">{formatPostTime(listing.postTimeIso)}</time>
      </div>
    </a>
  );
}

function ListingSkeletonDesktop() {
  return (
    <tr className="border-b border-slate-100 dark:border-slate-800/50">
      <td className="px-5 py-4">
        <div className="space-y-2">
          <Skeleton variant="text" height={16} className="w-32" />
          <Skeleton variant="text" height={12} className="w-20" />
        </div>
      </td>
      <td className="px-5 py-4">
        <Skeleton variant="text" height={16} className="w-16" />
      </td>
      <td className="px-5 py-4">
        <Skeleton variant="text" height={16} className="ml-auto w-20" />
      </td>
      <td className="px-5 py-4">
        <Skeleton variant="text" height={16} className="ml-auto w-20" />
      </td>
      <td className="px-5 py-4">
        <Skeleton variant="text" height={16} className="ml-auto w-16" />
      </td>
      <td className="px-5 py-4">
        <Skeleton variant="text" height={16} className="w-12" />
      </td>
      <td className="px-5 py-4">
        <Skeleton variant="text" height={16} className="ml-auto w-24" />
      </td>
    </tr>
  );
}

function ListingSkeletonMobile() {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white/80 p-4 dark:border-slate-800 dark:bg-slate-900/40">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="flex-1 space-y-2">
          <Skeleton variant="text" height={20} className="w-3/4" />
          <Skeleton variant="text" height={16} className="w-1/2" />
        </div>
        <div className="space-y-2 text-right">
          <Skeleton variant="text" height={24} className="w-20" />
          <Skeleton variant="text" height={12} className="w-16" />
        </div>
      </div>
      <div className="flex items-center justify-between">
        <div className="flex gap-2">
          <Skeleton variant="rectangular" height={24} className="w-12 rounded-full" />
          <Skeleton variant="rectangular" height={24} className="w-16 rounded-full" />
        </div>
        <Skeleton variant="text" height={16} className="w-24" />
      </div>
    </div>
  );
}

function DeviationBadge({ deviation }: { deviation?: number }) {
  if (typeof deviation !== "number") {
    return <span className="text-slate-500 dark:text-slate-400">--</span>;
  }

  const pct = (deviation * 100).toFixed(1);
  const label = deviation <= -0.05 ? "便宜" : deviation >= 0.05 ? "偏高" : "合理";
  const colorClass =
    deviation <= -0.05
      ? "bg-emerald-500/20 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400"
      : deviation >= 0.05
        ? "bg-rose-500/20 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400"
        : "bg-slate-200 text-slate-600 dark:bg-slate-700/40 dark:text-slate-300";

  return (
    <span className={clsx(
      "inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium transition-transform duration-200 hover:scale-105",
      colorClass
    )}>
      {deviation > 0 ? "+" : ""}
      {pct}%
      <span className="opacity-75">· {label}</span>
    </span>
  );
}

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
  return new Date(isoString).toLocaleString("zh-TW", {
    hour12: false,
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  });
};
