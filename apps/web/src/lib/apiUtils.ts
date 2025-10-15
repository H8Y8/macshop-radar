/**
 * API utilities for Next.js API routes
 * Provides CORS, caching, and rate limiting for public read-only API endpoints
 */

import { NextRequest, NextResponse } from "next/server";

/**
 * CORS headers for public read-only API
 */
export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Max-Age": "86400", // 24 hours
};

/**
 * Cache control header for 10-minute cache
 */
export const cacheHeaders = {
  "Cache-Control": "public, s-maxage=600, stale-while-revalidate=300",
};

/**
 * Rate limit configuration
 * 60 requests per minute per IP
 */
const RATE_LIMIT_WINDOW = 60 * 1000; // 1 minute in milliseconds
const RATE_LIMIT_MAX_REQUESTS = 60;

/**
 * In-memory rate limiter
 * Note: This is a simple implementation for development/single instance.
 * For production with multiple instances, use Redis or similar.
 */
const rateLimitStore = new Map<string, { count: number; resetAt: number }>();

/**
 * Clean up expired rate limit entries every 5 minutes
 */
setInterval(() => {
  const now = Date.now();
  for (const [key, value] of rateLimitStore.entries()) {
    if (value.resetAt < now) {
      rateLimitStore.delete(key);
    }
  }
}, 5 * 60 * 1000);

/**
 * Get client IP from request
 */
function getClientIp(request: NextRequest): string {
  // Try various headers in order of preference
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    return forwardedFor.split(",")[0].trim();
  }

  const realIp = request.headers.get("x-real-ip");
  if (realIp) {
    return realIp;
  }

  // Fallback to a default (should not happen in production)
  return "unknown";
}

/**
 * Check rate limit for a given identifier
 * Returns true if rate limit is exceeded
 */
export function checkRateLimit(identifier: string): {
  limited: boolean;
  remaining: number;
  resetAt: number;
} {
  const now = Date.now();
  const entry = rateLimitStore.get(identifier);

  if (!entry || entry.resetAt < now) {
    // Create new entry
    const resetAt = now + RATE_LIMIT_WINDOW;
    rateLimitStore.set(identifier, { count: 1, resetAt });
    return {
      limited: false,
      remaining: RATE_LIMIT_MAX_REQUESTS - 1,
      resetAt,
    };
  }

  // Increment existing entry
  entry.count++;

  const limited = entry.count > RATE_LIMIT_MAX_REQUESTS;
  const remaining = Math.max(0, RATE_LIMIT_MAX_REQUESTS - entry.count);

  return {
    limited,
    remaining,
    resetAt: entry.resetAt,
  };
}

/**
 * Rate limit middleware for API routes
 */
export function withRateLimit(request: NextRequest): NextResponse | null {
  const clientIp = getClientIp(request);
  const { limited, remaining, resetAt } = checkRateLimit(clientIp);

  if (limited) {
    const resetIn = Math.ceil((resetAt - Date.now()) / 1000);
    return NextResponse.json(
      {
        error: "Too Many Requests",
        message: "Rate limit exceeded. Please try again later.",
        retryAfter: resetIn,
      },
      {
        status: 429,
        headers: {
          ...corsHeaders,
          "Retry-After": resetIn.toString(),
          "X-RateLimit-Limit": RATE_LIMIT_MAX_REQUESTS.toString(),
          "X-RateLimit-Remaining": "0",
          "X-RateLimit-Reset": Math.floor(resetAt / 1000).toString(),
        },
      }
    );
  }

  // Rate limit not exceeded - headers will be added by the caller
  return null;
}

/**
 * Get rate limit headers for successful responses
 */
export function getRateLimitHeaders(request: NextRequest): Record<string, string> {
  const clientIp = getClientIp(request);
  const entry = rateLimitStore.get(clientIp);

  if (!entry) {
    return {
      "X-RateLimit-Limit": RATE_LIMIT_MAX_REQUESTS.toString(),
      "X-RateLimit-Remaining": RATE_LIMIT_MAX_REQUESTS.toString(),
      "X-RateLimit-Reset": Math.floor((Date.now() + RATE_LIMIT_WINDOW) / 1000).toString(),
    };
  }

  const remaining = Math.max(0, RATE_LIMIT_MAX_REQUESTS - entry.count);

  return {
    "X-RateLimit-Limit": RATE_LIMIT_MAX_REQUESTS.toString(),
    "X-RateLimit-Remaining": remaining.toString(),
    "X-RateLimit-Reset": Math.floor(entry.resetAt / 1000).toString(),
  };
}

/**
 * Handle OPTIONS requests for CORS preflight
 */
export function handleOptions(): NextResponse {
  return new NextResponse(null, {
    status: 204,
    headers: corsHeaders,
  });
}

/**
 * Create a JSON response with CORS, cache, and rate limit headers
 */
export function createApiResponse(
  data: unknown,
  request: NextRequest,
  options?: {
    status?: number;
    disableCache?: boolean;
  }
): NextResponse {
  const status = options?.status ?? 200;
  const headers = {
    ...corsHeaders,
    ...(options?.disableCache ? {} : cacheHeaders),
    ...getRateLimitHeaders(request),
    "Content-Type": "application/json",
  };

  return NextResponse.json(data, { status, headers });
}

/**
 * Create an error response with CORS headers
 */
export function createErrorResponse(
  error: string,
  message: string,
  request: NextRequest,
  status = 500
): NextResponse {
  return NextResponse.json(
    { error, message },
    {
      status,
      headers: {
        ...corsHeaders,
        ...getRateLimitHeaders(request),
        "Content-Type": "application/json",
      },
    }
  );
}

/**
 * API route wrapper that handles CORS, rate limiting, and error handling
 */
export function withApiMiddleware(
  handler: (request: NextRequest) => Promise<NextResponse>
) {
  return async (request: NextRequest): Promise<NextResponse> => {
    // Handle OPTIONS requests for CORS preflight
    if (request.method === "OPTIONS") {
      return handleOptions();
    }

    // Only allow GET requests
    if (request.method !== "GET") {
      return createErrorResponse(
        "Method Not Allowed",
        "Only GET requests are allowed",
        request,
        405
      );
    }

    // Check rate limit
    const rateLimitResponse = withRateLimit(request);
    if (rateLimitResponse) {
      return rateLimitResponse;
    }

    // Call the actual handler
    try {
      return await handler(request);
    } catch (error) {
      console.error("API route error:", error);
      const message = error instanceof Error ? error.message : "Internal server error";
      return createErrorResponse("Internal Server Error", message, request, 500);
    }
  };
}
