import { notFound } from "next/navigation";
import { getSupabaseClient } from "@/lib/supabase";
import { fetchLatestListings } from "@/lib/listingQueries";
import { formatNormalizedKey } from "@/lib/formatters";
import { ModelDetailClient } from "@/components/models/ModelDetailClient";
import type { PostIntent } from "@/types/enums";

interface ModelPageProps {
  params: Promise<{
    key: string;
  }>;
}

export default async function ModelPage({ params }: ModelPageProps) {
  const { key } = await params;
  const normalizedKey = decodeURIComponent(key);

  // Fetch model statistics and initial listings
  const [saleStats, wantedStats, saleListings, wantedListings] = await Promise.all([
    fetchModelStats(normalizedKey, "sale"),
    fetchModelStats(normalizedKey, "wanted"),
    fetchLatestListings({
      intent: "sale",
      limit: 10,
      timeframeHours: 2160, // 90 days default
      normalizedKey
    }).then((res) => res.listings),
    fetchLatestListings({
      intent: "wanted",
      limit: 10,
      timeframeHours: 2160, // 90 days
      normalizedKey
    }).then((res) => res.listings)
  ]);

  // If no data exists for this model, show 404
  if (!saleStats && !wantedStats && saleListings.length === 0 && wantedListings.length === 0) {
    notFound();
  }

  const modelName = formatNormalizedKey(normalizedKey);

  return (
    <ModelDetailClient
      normalizedKey={normalizedKey}
      modelName={modelName}
      saleStats={saleStats}
      wantedStats={wantedStats}
      initialSaleListings={saleListings}
      initialWantedListings={wantedListings}
    />
  );
}

interface ModelStats {
  median: number;
  p25: number;
  p75: number;
  min: number;
  max: number;
  sampleSize: number;
  updatedAt: string;
}

async function fetchModelStats(normalizedKey: string, intent: PostIntent): Promise<ModelStats | null> {
  const supabase = getSupabaseClient();

  const { data, error } = await supabase
    .from("rolling_14d_stats")
    .select("median, p25, p75, min_price, max_price, sample_size, updated_at")
    .eq("normalized_key", normalizedKey)
    .eq("post_intent", intent)
    .single();

  if (error || !data) {
    return null;
  }

  return {
    median: Number(data.median),
    p25: Number(data.p25),
    p75: Number(data.p75),
    min: Number(data.min_price),
    max: Number(data.max_price),
    sampleSize: data.sample_size,
    updatedAt: data.updated_at
  };
}


export async function generateMetadata({ params }: ModelPageProps) {
  const { key } = await params;
  const normalizedKey = decodeURIComponent(key);
  const modelName = formatNormalizedKey(normalizedKey);

  return {
    title: `${modelName} - 行情詳情 | MacShop Radar`,
    description: `查看 ${modelName} 的最新交易行情、價格統計和歷史趨勢`
  };
}
