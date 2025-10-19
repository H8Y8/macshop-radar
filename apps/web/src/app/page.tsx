import { HomePageClient } from "@/components/home/HomePageClient";
import { fetchLatestListings } from "@/lib/listingQueries";
import { fetchPopularModelsByModel } from "@/lib/statsQueries";
import type { ListingPreview } from "@/types/listings";
import type { PopularModelByModelSummary } from "@/types/stats";

// Disable caching for this dynamic page to ensure fresh data
export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function HomePage() {
  const [saleData, wantedData, popularModels] = await loadHomepageData();

  const heroStats = buildHeroStats({
    saleLatest: saleData.listings,
    wantedLatest: wantedData.listings,
    popularModels
  });

  return (
    <HomePageClient
      heroStats={heroStats}
      saleLatest={saleData.listings}
      wantedLatest={wantedData.listings}
      saleCursor={saleData.nextCursor}
      wantedCursor={wantedData.nextCursor}
      popularModels={popularModels}
    />
  );
}

async function loadHomepageData() {
  const [sale, wanted, popular] = await Promise.all([
    fetchLatestListings({ intent: "sale", limit: 20 }),
    fetchLatestListings({ intent: "wanted", limit: 20 }),
    fetchPopularModelsByModel("sale", 6)
  ]);

  return [sale, wanted, popular.items] as const;
}

function buildHeroStats({
  saleLatest,
  wantedLatest,
  popularModels
}: {
  saleLatest: ListingPreview[];
  wantedLatest: ListingPreview[];
  popularModels: PopularModelByModelSummary[];
}) {
  const totalPosts = saleLatest.length + wantedLatest.length;
  const hotModels = popularModels.length;
  const averageMedian = popularModels.length
    ? Math.round(popularModels.reduce((sum, item) => sum + item.avgMedian, 0) / popularModels.length)
    : 0;

  return [
    { label: "72 小時貼文", value: totalPosts || "—", help: "含販售 / 徵求" },
    { label: "熱門型號", value: hotModels || "—", help: "以貼文量計" },
    { label: "平均成交價", value: averageMedian ? averageMedian.toLocaleString("zh-TW") : "—", help: "所有類別" }
  ];
}
