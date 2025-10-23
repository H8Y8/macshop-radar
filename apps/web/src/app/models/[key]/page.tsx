import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { fetchLatestListings } from "@/lib/listingQueries";
import { extractModelFromKey } from "@/lib/formatters";
import { fetchModelWithCapacities } from "@/lib/statsQueries";
import { ModelDetailClient } from "@/components/models/ModelDetailClient";

// Disable caching for this dynamic page to ensure fresh data
export const dynamic = 'force-dynamic';
export const revalidate = 0;

interface ModelPageProps {
  params: Promise<{
    key: string;
  }>;
}

export default async function ModelPage({ params }: ModelPageProps) {
  const { key } = await params;
  const decodedKey = decodeURIComponent(key);

  // Fetch model with all capacity variants
  const modelData = await fetchModelWithCapacities(decodedKey);

  if (!modelData || modelData.variants.length === 0) {
    notFound();
  }

  // Determine which variant to show initially
  // Priority: 1) exact match with key, 2) most popular (highest sample size)
  let initialVariant = modelData.variants[0];

  // Check if key is a full normalized_key that matches one of the variants
  const exactMatch = modelData.variants.find(v => v.normalizedKey === decodedKey);
  if (exactMatch) {
    initialVariant = exactMatch;
  } else {
    // Find most popular variant (highest sample size for sale intent)
    let maxSampleSize = 0;
    modelData.variants.forEach(variant => {
      const sampleSize = variant.saleStats?.sampleSize || 0;
      if (sampleSize > maxSampleSize) {
        maxSampleSize = sampleSize;
        initialVariant = variant;
      }
    });
  }

  // Fetch initial listings for the selected variant
  const [saleListings, wantedListings] = await Promise.all([
    fetchLatestListings({
      intent: "sale",
      limit: 10,
      timeframeHours: 2160, // 90 days default
      normalizedKey: initialVariant.normalizedKey
    }).then((res) => res.listings),
    fetchLatestListings({
      intent: "wanted",
      limit: 10,
      timeframeHours: 2160,
      normalizedKey: initialVariant.normalizedKey
    }).then((res) => res.listings)
  ]);

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const siteOrigin = siteUrl.replace(/\/$/, "");
  const pageUrl = `${siteOrigin}/models/${encodeURIComponent(decodedKey)}`;

  const saleVariantStats = modelData.variants
    .map(variant => variant.saleStats ? {
      key: variant.normalizedKey,
      displayName: variant.displayName,
      stats: variant.saleStats
    } : null)
    .filter((variant): variant is { key: string; displayName: string; stats: { min: number; max: number; median: number; sampleSize: number; updatedAt: string } } => Boolean(variant));

  const totalOfferCount = saleVariantStats.reduce((sum, variant) => sum + variant.stats.sampleSize, 0);
  const lowPrice = saleVariantStats.length > 0 ? Math.min(...saleVariantStats.map((variant) => variant.stats.min)) : undefined;
  const highPrice = saleVariantStats.length > 0 ? Math.max(...saleVariantStats.map((variant) => variant.stats.max)) : undefined;
  const productJsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${pageUrl}#product`,
    name: modelData.displayName,
    url: pageUrl,
    description: `${modelData.displayName} 的最新交易行情、價格統計與 PTT MacShop 貼文趨勢。`,
    category: modelData.category,
    brand: {
      "@type": "Brand",
      name: "Apple"
    },
    offers: saleVariantStats.length > 0 ? {
      "@type": "AggregateOffer",
      priceCurrency: "TWD",
      lowPrice,
      highPrice,
      offerCount: totalOfferCount,
      availability: "https://schema.org/InStock",
      itemCondition: "https://schema.org/UsedCondition"
    } : undefined,
    additionalProperty: saleVariantStats.map((variant) => ({
      "@type": "PropertyValue",
      name: "變體",
      value: variant.displayName
    }))
  };

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "首頁",
        item: siteOrigin
      },
      {
        "@type": "ListItem",
        position: 2,
        name: "所有型號",
        item: `${siteOrigin}/models`
      },
      {
        "@type": "ListItem",
        position: 3,
        name: modelData.displayName,
        item: pageUrl
      }
    ]
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <ModelDetailClient
        modelData={modelData}
        initialVariant={initialVariant}
        initialSaleListings={saleListings}
        initialWantedListings={wantedListings}
      />
    </>
  );
}

export async function generateMetadata({ params }: ModelPageProps): Promise<Metadata> {
  const { key } = await params;
  const decodedKey = decodeURIComponent(key);

  // Try to extract model name
  const modelName = extractModelFromKey(decodedKey) || decodedKey;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const siteOrigin = siteUrl.replace(/\/$/, "");
  const path = `/models/${encodeURIComponent(decodedKey)}`;
  const pageTitle = `${modelName} - 行情詳情 | MacShop Radar`;
  const description = `查看 ${modelName} 的最新交易行情、價格統計和歷史趨勢`;
  const ogImageUrl = `${siteOrigin}/api/og?title=${encodeURIComponent(modelName)}`;

  return {
    title: pageTitle,
    description,
    alternates: {
      canonical: path
    },
    openGraph: {
      type: "article",
      url: `${siteOrigin}${path}`,
      title: pageTitle,
      description,
      siteName: "MacShop Radar",
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: `${modelName} 行情詳情`
        }
      ]
    },
    twitter: {
      card: "summary_large_image",
      title: pageTitle,
      description,
      images: [ogImageUrl]
    },
    robots: {
      index: true,
      follow: true
    }
  };
}
