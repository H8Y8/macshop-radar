/**
 * GET /api/models
 *
 * Returns popular models ranked by sample size (14-day rolling window)
 *
 * Query parameters:
 * - intent: "sale" | "wanted" (optional, default: "sale")
 * - limit: number (optional, default: 6, max: 50)
 *
 * Response: PopularModelsResponse
 * - items: PopularModelSummary[]
 *   - normalizedKey: string
 *   - displayName: string
 *   - median: number (TWD)
 *   - delta7: number (7-day price change ratio, e.g., 0.05 = +5%)
 *   - sampleSize: number (number of listings in 14-day window)
 * - generatedAt: string (ISO 8601)
 *
 * Features:
 * - Public read-only API
 * - CORS enabled
 * - 10-minute cache
 * - Rate limited: 60 req/min
 *
 * Requirements: 2.1, 3.1, 3.2, 8.3
 */

import { NextRequest } from "next/server";
import { withApiMiddleware, createApiResponse, createErrorResponse } from "@/lib/apiUtils";
import { fetchPopularModels } from "@/lib/statsQueries";

async function handleModelsRequest(request: NextRequest) {
  const { searchParams } = new URL(request.url);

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

  // Parse optional parameter: limit
  const limitParam = searchParams.get("limit");
  const limit = limitParam ? Math.min(Math.max(1, parseInt(limitParam, 10)), 50) : 6;

  if (limitParam && Number.isNaN(limit)) {
    return createErrorResponse(
      "Bad Request",
      'Parameter "limit" must be a valid number',
      request,
      400
    );
  }

  try {
    const data = await fetchPopularModels(intent as "sale" | "wanted", limit);

    return createApiResponse(data, request);
  } catch (error) {
    console.error("[API /models] Error fetching popular models:", error);
    const message = error instanceof Error ? error.message : "Failed to fetch popular models";
    return createErrorResponse("Internal Server Error", message, request, 500);
  }
}

export const GET = withApiMiddleware(handleModelsRequest);
