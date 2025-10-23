import type { MetadataRoute } from "next";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
const siteOrigin = siteUrl.replace(/\/$/, "");

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/models", "/guides"],
        disallow: ["/api", "/api/*", "/uiverse-demo"]
      }
    ],
    sitemap: [`${siteOrigin}/sitemap.xml`],
    host: siteOrigin
  };
}
