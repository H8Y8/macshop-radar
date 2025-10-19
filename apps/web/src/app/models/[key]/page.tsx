import { notFound } from "next/navigation";
import { fetchLatestListings } from "@/lib/listingQueries";
import { extractModelFromKey, formatNormalizedKey } from "@/lib/formatters";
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

  return (
    <ModelDetailClient
      modelData={modelData}
      initialVariant={initialVariant}
      initialSaleListings={saleListings}
      initialWantedListings={wantedListings}
    />
  );
}

export async function generateMetadata({ params }: ModelPageProps) {
  const { key } = await params;
  const decodedKey = decodeURIComponent(key);

  // Try to extract model name
  const modelName = extractModelFromKey(decodedKey) || decodedKey;

  return {
    title: `${modelName} - 行情詳情 | MacShop Radar`,
    description: `查看 ${modelName} 的最新交易行情、價格統計和歷史趨勢`
  };
}
