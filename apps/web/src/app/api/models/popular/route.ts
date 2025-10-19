import { NextResponse } from "next/server";
import { fetchPopularModelsByModel } from "@/lib/statsQueries";

/**
 * GET /api/models/popular
 * Returns popular models aggregated by model name (not by capacity)
 *
 * Query Parameters:
 * - intent: "sale" | "wanted" (default: "sale")
 * - limit: number (default: 6, max: 20)
 *
 * Response:
 * {
 *   items: PopularModelByModelSummary[],
 *   generatedAt: string (ISO timestamp)
 * }
 *
 * Each PopularModelByModelSummary contains:
 * - model: string - Model name
 * - displayName: string - Display name for UI
 * - category: string - Product category
 * - minPrice: number - Lowest price across all capacities
 * - maxPrice: number - Highest price across all capacities
 * - avgMedian: number - Average median price across capacities
 * - totalSampleSize: number - Total number of listings
 * - capacityCount: number - Number of different capacities available
 * - delta7: number - 7-day weighted price change (0.05 = +5%)
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const intent = searchParams.get("intent") as "sale" | "wanted" | null;
    const limitParam = searchParams.get("limit");

    // Validate intent
    const validIntent = intent === "wanted" ? "wanted" : "sale";

    // Validate limit
    let limit = 6;
    if (limitParam) {
      const parsed = parseInt(limitParam, 10);
      if (!isNaN(parsed) && parsed > 0 && parsed <= 20) {
        limit = parsed;
      }
    }

    // Fetch popular models
    const result = await fetchPopularModelsByModel(validIntent, limit);

    // Return with cache headers (30 minutes)
    return NextResponse.json(result, {
      status: 200,
      headers: {
        "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=900",
        "Content-Type": "application/json",
      },
    });
  } catch (error) {
    console.error("Error fetching popular models:", error);

    return NextResponse.json(
      {
        error: "Failed to fetch popular models",
        message: error instanceof Error ? error.message : "Unknown error",
      },
      {
        status: 500,
        headers: {
          "Content-Type": "application/json",
        },
      }
    );
  }
}

// Allow CORS for public API
export async function OPTIONS() {
  return new NextResponse(null, {
    status: 200,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    },
  });
}
