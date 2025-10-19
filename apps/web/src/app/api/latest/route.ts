/**
 * GET /api/latest
 *
 * Returns latest listings with optional filtering
 *
 * Query parameters:
 * - intent: "sale" | "wanted" (required)
 * - limit: number (optional, default: 50, max: 200)
 * - cursor: string (optional, for pagination)
 * - timeframeHours: number (optional, default: 72, max: 168)
 * - normalizedKey: string (optional, filter by exact normalized_key)
 * - category: string (optional, filter by category)
 * - model: string (optional, filter by model name)
 * - capacity: number (optional, filter by capacity)
 * - tradeType: string (optional, filter by trade type)
 *
 * Response: LatestListingsResponse
 * - intent: "sale" | "wanted"
 * - listings: ListingPreview[]
 * - nextCursor?: string
 * - generatedAt: string (ISO 8601)
 *
 * Features:
 * - Public read-only API
 * - CORS enabled
 * - 10-minute cache
 * - Rate limited: 60 req/min
 *
 * Requirements: 3.1, 3.2, 8.3
 */

import { NextRequest } from "next/server";
import { withApiMiddleware, createApiResponse, createErrorResponse } from "@/lib/apiUtils";
import { fetchLatestListings } from "@/lib/listingQueries";
import type { PostIntent } from "@/types/enums";

async function handleLatestRequest(request: NextRequest) {
  const { searchParams } = new URL(request.url);

  // Validate required parameter: intent
  const intent = searchParams.get("intent");
  if (!intent || (intent !== "sale" && intent !== "wanted")) {
    return createErrorResponse(
      "Bad Request",
      'Parameter "intent" must be either "sale" or "wanted"',
      request,
      400
    );
  }

  // Parse optional parameters
  const limitParam = searchParams.get("limit");
  const limit = limitParam ? Math.min(Math.max(1, parseInt(limitParam, 10)), 200) : 50;

  const cursor = searchParams.get("cursor") || undefined;

  const timeframeParam = searchParams.get("timeframeHours");
  const timeframeHours = timeframeParam
    ? Math.min(Math.max(1, parseInt(timeframeParam, 10)), 168) // Max 7 days
    : 72; // Default 3 days

  // Parse filter parameters
  const normalizedKey = searchParams.get("normalizedKey") || undefined;
  const category = searchParams.get("category") || undefined;
  const model = searchParams.get("model") || undefined;
  const capacityParam = searchParams.get("capacity");
  const capacity = capacityParam ? parseInt(capacityParam, 10) : undefined;
  const tradeType = searchParams.get("tradeType") || undefined;

  // Validate parsed values
  if (limitParam && Number.isNaN(limit)) {
    return createErrorResponse(
      "Bad Request",
      'Parameter "limit" must be a valid number',
      request,
      400
    );
  }

  if (timeframeParam && Number.isNaN(timeframeHours)) {
    return createErrorResponse(
      "Bad Request",
      'Parameter "timeframeHours" must be a valid number',
      request,
      400
    );
  }

  if (capacityParam && Number.isNaN(capacity!)) {
    return createErrorResponse(
      "Bad Request",
      'Parameter "capacity" must be a valid number',
      request,
      400
    );
  }

  // Validate category
  if (category && !["iphone", "ipad", "mac", "watch", "airpods"].includes(category)) {
    return createErrorResponse(
      "Bad Request",
      'Parameter "category" must be one of: iphone, ipad, mac, watch, airpods',
      request,
      400
    );
  }

  // Validate tradeType
  if (tradeType && !["face_to_face", "shipping", "both"].includes(tradeType)) {
    return createErrorResponse(
      "Bad Request",
      'Parameter "tradeType" must be one of: face_to_face, shipping, both',
      request,
      400
    );
  }

  try {
    const data = await fetchLatestListings({
      intent: intent as PostIntent,
      limit,
      cursor,
      timeframeHours,
      normalizedKey,
      category: category as any,
      model,
      capacity,
      tradeType: tradeType as any,
    });

    return createApiResponse(data, request);
  } catch (error) {
    console.error("[API /latest] Error fetching listings:", error);
    const message = error instanceof Error ? error.message : "Failed to fetch listings";
    return createErrorResponse("Internal Server Error", message, request, 500);
  }
}

export const GET = withApiMiddleware(handleLatestRequest);
