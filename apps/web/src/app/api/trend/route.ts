/**
 * GET /api/trend
 *
 * Returns daily median price and volume trend data for a specific model
 *
 * Query parameters:
 * - key: string (required, normalized_key of the product)
 * - intent: "sale" | "wanted" (optional, default: "sale")
 * - range: "30d" | "90d" | "180d" | "365d" (optional, default: "90d")
 *
 * Response: TrendResponse
 * - series: TrendSeries
 *   - normalizedKey: string
 *   - intent: "sale" | "wanted"
 *   - range: "30d" | "90d" | "180d" | "365d"
 *   - data: TrendDatum[]
 *     - day: string (YYYY-MM-DD)
 *     - median: number (TWD, daily median price)
 *     - volume: number (number of listings on that day)
 * - generatedAt: string (ISO 8601)
 *
 * Features:
 * - Public read-only API
 * - CORS enabled
 * - 10-minute cache
 * - Rate limited: 60 req/min
 *
 * Requirements: 2.5, 3.1, 3.2, 8.3
 */

import { NextRequest } from "next/server";
import { withApiMiddleware, createApiResponse, createErrorResponse } from "@/lib/apiUtils";
import { fetchTrendSeries } from "@/lib/statsQueries";

const VALID_RANGES = ["30d", "90d", "180d", "365d"] as const;
type ValidRange = (typeof VALID_RANGES)[number];

async function handleTrendRequest(request: NextRequest) {
  const { searchParams } = new URL(request.url);

  // Validate required parameter: key
  const key = searchParams.get("key");
  if (!key || key.trim() === "") {
    return createErrorResponse(
      "Bad Request",
      'Parameter "key" (normalized_key) is required',
      request,
      400
    );
  }

  // Parse optional parameter: intent
  const intent = searchParams.get("intent") || "sale";
  if (intent !== "sale" && intent !== "wanted") {
    return createErrorResponse(
      "Bad Request",
      'Parameter "intent" must be either "sale" or "wanted"',
      request,
      400
    );
  }

  // Parse optional parameter: range
  const range = (searchParams.get("range") || "90d") as ValidRange;
  if (!VALID_RANGES.includes(range)) {
    return createErrorResponse(
      "Bad Request",
      `Parameter "range" must be one of: ${VALID_RANGES.join(", ")}`,
      request,
      400
    );
  }

  try {
    const data = await fetchTrendSeries({
      normalizedKey: key,
      intent: intent as "sale" | "wanted",
      range,
    });

    // Check if we got any data
    if (data.series.data.length === 0) {
      return createErrorResponse(
        "Not Found",
        `No trend data found for key "${key}" with intent "${intent}" in the last ${range}`,
        request,
        404
      );
    }

    return createApiResponse(data, request);
  } catch (error) {
    console.error("[API /trend] Error fetching trend:", error);
    const message = error instanceof Error ? error.message : "Failed to fetch trend data";
    return createErrorResponse("Internal Server Error", message, request, 500);
  }
}

export const GET = withApiMiddleware(handleTrendRequest);
