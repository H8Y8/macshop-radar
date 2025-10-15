/**
 * GET /api/stats
 *
 * Returns 14-day rolling statistics for a specific model
 *
 * Query parameters:
 * - key: string (required, normalized_key of the product)
 * - intent: "sale" | "wanted" (optional, default: "sale")
 *
 * Response:
 * - normalizedKey: string
 * - intent: "sale" | "wanted"
 * - median: number (TWD, 14-day rolling median price)
 * - p25: number (TWD, 25th percentile)
 * - p75: number (TWD, 75th percentile)
 * - min: number (TWD, minimum price in 14-day window)
 * - max: number (TWD, maximum price in 14-day window)
 * - sampleSize: number (number of listings in 14-day window)
 * - updatedAt: string (ISO 8601, when stats were last calculated)
 * - generatedAt: string (ISO 8601, when this response was generated)
 *
 * Features:
 * - Public read-only API
 * - CORS enabled
 * - 10-minute cache
 * - Rate limited: 60 req/min
 *
 * Requirements: 2.1, 2.2, 2.4, 3.1, 3.2, 8.3
 */

import { NextRequest } from "next/server";
import { withApiMiddleware, createApiResponse, createErrorResponse } from "@/lib/apiUtils";
import { getSupabaseClient } from "@/lib/supabase";
import type { RollingMedianRow } from "@/types/stats";

async function handleStatsRequest(request: NextRequest) {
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

  try {
    const supabase = getSupabaseClient();

    const { data, error } = await supabase
      .from("rolling_14d_stats")
      .select("normalized_key, post_intent, median, p25, p75, min_price, max_price, sample_size, updated_at")
      .eq("normalized_key", key)
      .eq("post_intent", intent)
      .single();

    if (error) {
      // Check if it's a "not found" error
      if (error.code === "PGRST116") {
        return createErrorResponse(
          "Not Found",
          `No statistics found for key "${key}" with intent "${intent}"`,
          request,
          404
        );
      }
      throw error;
    }

    if (!data) {
      return createErrorResponse(
        "Not Found",
        `No statistics found for key "${key}" with intent "${intent}"`,
        request,
        404
      );
    }

    const response = {
      normalizedKey: data.normalized_key,
      intent: data.post_intent,
      median: Number(data.median),
      p25: Number(data.p25),
      p75: Number(data.p75),
      min: Number(data.min_price),
      max: Number(data.max_price),
      sampleSize: data.sample_size,
      updatedAt: data.updated_at,
      generatedAt: new Date().toISOString(),
    };

    return createApiResponse(response, request);
  } catch (error) {
    console.error("[API /stats] Error fetching stats:", error);
    const message = error instanceof Error ? error.message : "Failed to fetch statistics";
    return createErrorResponse("Internal Server Error", message, request, 500);
  }
}

export const GET = withApiMiddleware(handleStatsRequest);
