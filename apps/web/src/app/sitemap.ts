import type { MetadataRoute } from "next";
import { fetchPopularModelsByModel } from "@/lib/statsQueries";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
const siteOrigin = siteUrl.replace(/\/$/, "");

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const routes: MetadataRoute.Sitemap = [
    {
      url: `${siteOrigin}/`,
      lastModified: now,
      changeFrequency: "hourly",
      priority: 1
    },
    {
      url: `${siteOrigin}/models`,
      lastModified: now,
      changeFrequency: "hourly",
      priority: 0.9
    },
    {
      url: `${siteOrigin}/guides/faq`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.5
    }
  ];

  try {
    const popular = await fetchPopularModelsByModel("sale", 100);
    const modelRoutes = popular.items.map((item) => ({
      url: `${siteOrigin}/models/${encodeURIComponent(item.primaryKey)}`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.7
    }));
    routes.push(...modelRoutes);
  } catch (error) {
    console.error("Failed to build sitemap model entries", error);
  }

  return routes;
}
