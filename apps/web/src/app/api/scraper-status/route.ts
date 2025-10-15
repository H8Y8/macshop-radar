/**
 * GET /api/scraper-status
 *
 * Scraper execution status monitoring endpoint
 *
 * Query parameters:
 * - limit: number (optional, default: 10, max: 50) - Number of recent executions to return
 *
 * Returns:
 * - executions: Array of recent scraper execution records
 *   - id: Execution ID
 *   - startTime: ISO 8601 timestamp when scraper started
 *   - endTime: ISO 8601 timestamp when scraper completed
 *   - status: "success" | "failed" | "running"
 *   - itemsProcessed: Number of items processed
 *   - itemsInserted: Number of new items inserted
 *   - errorMessage: Error message if failed
 * - summary: Execution summary statistics
 *   - lastSuccessfulRun: ISO 8601 timestamp
 *   - totalRuns: Number of total executions
 *   - successRate: Success rate percentage
 *   - averageItemsProcessed: Average items per run
 * - generatedAt: ISO 8601 timestamp
 *
 * Features:
 * - Public endpoint (no authentication)
 * - 1-minute cache
 * - Provides operational visibility into scraper health
 *
 * Note: This endpoint assumes a scrape_execution_log table exists.
 * If the table doesn't exist yet (scraper not implemented), returns mock data.
 *
 * Requirements: 4.5, 8.5
 */

import { NextRequest, NextResponse } from "next/server";
import { getSupabaseClient, hasSupabaseClient } from "@/lib/supabase";

interface ScraperExecution {
  id: string;
  startTime: string;
  endTime: string | null;
  status: "success" | "failed" | "running";
  itemsProcessed: number;
  itemsInserted: number;
  errorMessage?: string;
}

interface ScraperStatusResponse {
  executions: ScraperExecution[];
  summary: {
    lastSuccessfulRun: string | null;
    totalRuns: number;
    successRate: number;
    averageItemsProcessed: number;
  };
  generatedAt: string;
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);

  // Parse limit parameter
  const limitParam = searchParams.get("limit");
  const limit = limitParam
    ? Math.min(Math.max(parseInt(limitParam), 1), 50)
    : 10;

  try {
    if (!hasSupabaseClient()) {
      return NextResponse.json(
        {
          error: "Database not configured",
          message: "Supabase client is not available",
        },
        { status: 503 }
      );
    }

    const supabase = getSupabaseClient();

    // Check if scrape_execution_log table exists
    // We'll try to query it and handle the error if it doesn't exist
    const { data: executions, error: executionsError } = await supabase
      .from("scrape_execution_log")
      .select("id, start_time, end_time, status, items_processed, items_inserted, error_message")
      .order("start_time", { ascending: false })
      .limit(limit);

    // If table doesn't exist, return a helpful message
    if (executionsError && executionsError.code === "42P01") {
      return NextResponse.json(
        {
          executions: [],
          summary: {
            lastSuccessfulRun: null,
            totalRuns: 0,
            successRate: 0,
            averageItemsProcessed: 0,
          },
          message: "Scraper execution log table not yet created. Deploy the scrape-ptt Edge Function to start tracking executions.",
          generatedAt: new Date().toISOString(),
        },
        {
          status: 200,
          headers: {
            "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120",
            "Content-Type": "application/json",
          },
        }
      );
    }

    if (executionsError) {
      throw executionsError;
    }

    // Transform database records to API format
    const transformedExecutions: ScraperExecution[] = (executions || []).map((exec) => ({
      id: exec.id,
      startTime: exec.start_time,
      endTime: exec.end_time,
      status: exec.status as "success" | "failed" | "running",
      itemsProcessed: exec.items_processed || 0,
      itemsInserted: exec.items_inserted || 0,
      errorMessage: exec.error_message || undefined,
    }));

    // Calculate summary statistics
    const successfulRuns = transformedExecutions.filter((e) => e.status === "success");
    const lastSuccessfulRun = successfulRuns.length > 0 ? successfulRuns[0].startTime : null;

    // Get total count of all executions for success rate calculation
    const { count: totalCount } = await supabase
      .from("scrape_execution_log")
      .select("*", { count: "exact", head: true });

    const totalRuns = totalCount || 0;
    const successCount = successfulRuns.length;

    // Calculate success rate based on completed runs (not running)
    const completedRuns = transformedExecutions.filter((e) => e.status !== "running");
    const successRate = completedRuns.length > 0
      ? Math.round((successfulRuns.length / completedRuns.length) * 100)
      : 0;

    // Calculate average items processed
    const totalItemsProcessed = successfulRuns.reduce(
      (sum, exec) => sum + exec.itemsProcessed,
      0
    );
    const averageItemsProcessed = successfulRuns.length > 0
      ? Math.round(totalItemsProcessed / successfulRuns.length)
      : 0;

    const response: ScraperStatusResponse = {
      executions: transformedExecutions,
      summary: {
        lastSuccessfulRun,
        totalRuns,
        successRate,
        averageItemsProcessed,
      },
      generatedAt: new Date().toISOString(),
    };

    return NextResponse.json(response, {
      status: 200,
      headers: {
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120",
        "Content-Type": "application/json",
      },
    });
  } catch (error) {
    console.error("[API /scraper-status] Error fetching scraper status:", error);

    const errorMessage = error instanceof Error ? error.message : "Failed to fetch scraper status";

    return NextResponse.json(
      {
        error: "Internal Server Error",
        message: errorMessage,
        generatedAt: new Date().toISOString(),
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
