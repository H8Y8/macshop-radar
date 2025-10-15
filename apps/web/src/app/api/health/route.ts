/**
 * GET /api/health
 *
 * Health check endpoint for monitoring system availability
 *
 * Returns:
 * - status: "healthy" | "degraded" | "unhealthy"
 * - timestamp: ISO 8601 timestamp
 * - checks: Object with individual health check results
 *   - database: Connection status and response time
 *   - dataFreshness: Latest post time and staleness
 * - uptime: Server uptime in seconds
 *
 * HTTP Status Codes:
 * - 200: System healthy
 * - 503: System unhealthy or degraded
 *
 * Features:
 * - Public endpoint (no authentication)
 * - No caching (always fresh status)
 * - Detailed component-level health information
 *
 * Requirements: 4.5, 8.5
 */

import { NextRequest, NextResponse } from "next/server";
import { getSupabaseClient, hasSupabaseClient } from "@/lib/supabase";

interface HealthCheckResult {
  status: "healthy" | "degraded" | "unhealthy";
  timestamp: string;
  checks: {
    database: DatabaseHealthCheck;
    dataFreshness: DataFreshnessCheck;
  };
  uptime: number;
}

interface DatabaseHealthCheck {
  status: "healthy" | "unhealthy";
  responseTime?: number; // milliseconds
  error?: string;
}

interface DataFreshnessCheck {
  status: "healthy" | "degraded" | "unhealthy";
  latestPostTime?: string;
  minutesSinceLastPost?: number;
  message?: string;
  error?: string;
}

const startTime = Date.now();

/**
 * Check database connection and measure response time
 */
async function checkDatabase(): Promise<DatabaseHealthCheck> {
  if (!hasSupabaseClient()) {
    return {
      status: "unhealthy",
      error: "Supabase client not configured",
    };
  }

  try {
    const supabase = getSupabaseClient();
    const startTime = Date.now();

    // Simple query to check database connectivity
    const { error } = await supabase
      .from("listings")
      .select("id")
      .limit(1);

    const responseTime = Date.now() - startTime;

    if (error) {
      return {
        status: "unhealthy",
        responseTime,
        error: error.message,
      };
    }

    return {
      status: "healthy",
      responseTime,
    };
  } catch (error) {
    return {
      status: "unhealthy",
      error: error instanceof Error ? error.message : "Unknown database error",
    };
  }
}

/**
 * Check data freshness by querying the most recent post
 * Warns if no new posts in the last 15 minutes
 */
async function checkDataFreshness(): Promise<DataFreshnessCheck> {
  if (!hasSupabaseClient()) {
    return {
      status: "unhealthy",
      error: "Supabase client not configured",
    };
  }

  try {
    const supabase = getSupabaseClient();

    // Get the most recent post time
    const { data, error } = await supabase
      .from("listings")
      .select("post_time")
      .order("post_time", { ascending: false })
      .limit(1)
      .single();

    if (error) {
      return {
        status: "unhealthy",
        error: error.message,
      };
    }

    if (!data || !data.post_time) {
      return {
        status: "unhealthy",
        message: "No listings found in database",
      };
    }

    const latestPostTime = new Date(data.post_time);
    const now = new Date();
    const minutesSinceLastPost = Math.floor(
      (now.getTime() - latestPostTime.getTime()) / (1000 * 60)
    );

    // Determine status based on staleness
    // Healthy: < 15 minutes
    // Degraded: 15-30 minutes
    // Unhealthy: > 30 minutes
    let status: "healthy" | "degraded" | "unhealthy";
    let message: string;

    if (minutesSinceLastPost < 15) {
      status = "healthy";
      message = "Data is fresh";
    } else if (minutesSinceLastPost < 30) {
      status = "degraded";
      message = `Warning: No new posts in ${minutesSinceLastPost} minutes`;
    } else {
      status = "unhealthy";
      message = `Critical: No new posts in ${minutesSinceLastPost} minutes`;
    }

    return {
      status,
      latestPostTime: latestPostTime.toISOString(),
      minutesSinceLastPost,
      message,
    };
  } catch (error) {
    return {
      status: "unhealthy",
      error: error instanceof Error ? error.message : "Unknown error checking data freshness",
    };
  }
}

/**
 * Aggregate overall system health status
 */
function determineOverallStatus(
  dbHealth: DatabaseHealthCheck,
  freshnessHealth: DataFreshnessCheck
): "healthy" | "degraded" | "unhealthy" {
  // System is unhealthy if any critical component is unhealthy
  if (dbHealth.status === "unhealthy" || freshnessHealth.status === "unhealthy") {
    return "unhealthy";
  }

  // System is degraded if any component is degraded
  if (freshnessHealth.status === "degraded") {
    return "degraded";
  }

  return "healthy";
}

export async function GET(request: NextRequest) {
  try {
    // Run health checks in parallel
    const [databaseCheck, dataFreshnessCheck] = await Promise.all([
      checkDatabase(),
      checkDataFreshness(),
    ]);

    // Determine overall status
    const overallStatus = determineOverallStatus(databaseCheck, dataFreshnessCheck);

    // Calculate uptime in seconds
    const uptime = Math.floor((Date.now() - startTime) / 1000);

    const result: HealthCheckResult = {
      status: overallStatus,
      timestamp: new Date().toISOString(),
      checks: {
        database: databaseCheck,
        dataFreshness: dataFreshnessCheck,
      },
      uptime,
    };

    // Return 503 if system is unhealthy, 200 otherwise
    const statusCode = overallStatus === "unhealthy" ? 503 : 200;

    return NextResponse.json(result, {
      status: statusCode,
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
        "Content-Type": "application/json",
      },
    });
  } catch (error) {
    console.error("[API /health] Error performing health check:", error);

    const errorResult: HealthCheckResult = {
      status: "unhealthy",
      timestamp: new Date().toISOString(),
      checks: {
        database: {
          status: "unhealthy",
          error: "Health check failed",
        },
        dataFreshness: {
          status: "unhealthy",
          error: "Health check failed",
        },
      },
      uptime: Math.floor((Date.now() - startTime) / 1000),
    };

    return NextResponse.json(errorResult, {
      status: 503,
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
        "Content-Type": "application/json",
      },
    });
  }
}
