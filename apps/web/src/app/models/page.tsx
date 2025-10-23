import { ModelsPageClient } from "@/components/models/ModelsPageClient";
import { fetchPopularModelsByModel } from "@/lib/statsQueries";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "所有產品型號 | MacShop Radar",
  description: "瀏覽所有 Apple 產品型號的市場行情，包括 iPhone、iPad、Mac、Apple Watch 和 AirPods 的價格趨勢與交易統計。",
};

// Disable caching for fresh data
export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function ModelsPage() {
  // Fetch all models (increased limit to get comprehensive list)
  const { items: allModels } = await fetchPopularModelsByModel("sale", 200);

  return <ModelsPageClient allModels={allModels} />;
}
