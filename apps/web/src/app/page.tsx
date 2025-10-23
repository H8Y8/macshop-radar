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

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const siteOrigin = siteUrl.replace(/\/$/, "");
  const trendingList = popularModels.slice(0, 12).map((item, index) => ({
    "@type": "ListItem",
    position: index + 1,
    name: item.displayName,
    url: `${siteOrigin}/models/${encodeURIComponent(item.primaryKey)}`,
    item: {
      "@type": "Product",
      name: item.displayName,
      category: item.category,
      offers: {
        "@type": "AggregateOffer",
        priceCurrency: "TWD",
        lowPrice: item.minPrice,
        highPrice: item.maxPrice,
        offerCount: item.totalSampleSize
      }
    }
  }));

  const homepageJsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": `${siteOrigin}/#webpage`,
    url: siteOrigin,
    name: "MacShop Radar 首頁",
    inLanguage: "zh-Hant",
    description: "即時追蹤 PTT MacShop Apple 產品行情，掌握熱門型號價格趨勢。",
    isPartOf: {
      "@type": "WebSite",
      "@id": `${siteOrigin}/#website`,
      name: "MacShop Radar",
      url: siteOrigin
    },
    potentialAction: [
      {
        "@type": "SearchAction",
        target: `${siteOrigin}/models?query={search_term_string}`,
        "query-input": "required name=search_term_string"
      }
    ],
    primaryImageOfPage: {
      "@type": "ImageObject",
      url: `${siteOrigin}/api/og?title=${encodeURIComponent("MacShop Radar")}`,
      width: 1200,
      height: 630
    },
    mainEntity: {
      "@type": "ItemList",
      name: "熱門 Apple 型號",
      numberOfItems: trendingList.length,
      itemListElement: trendingList
    }
  };

  const organizationJsonLd = {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${siteOrigin}/#organization`,
    name: "MacShop Radar",
    url: siteOrigin,
    sameAs: [
      "https://www.ptt.cc/bbs/MacShop/index.html"
    ]
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(homepageJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd) }}
      />
      <HomePageClient
        heroStats={heroStats}
        saleLatest={saleData.listings}
        wantedLatest={wantedData.listings}
        saleCursor={saleData.nextCursor}
        wantedCursor={wantedData.nextCursor}
        popularModels={popularModels}
      />
    </>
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
