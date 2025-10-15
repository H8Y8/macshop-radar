import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

/**
 * Scheduled statistics calculator
 *
 * Responsibilities (Requirements: 2.1, 2.2, 8.5):
 * - Refresh rolling_14d_stats materialized view
 * - Upsert daily median and volume rollups
 * - Derive popular model rankings for monitoring
 */

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

interface StatsResult {
  success: boolean;
  timestamp: string;
  operations: {
    refreshedMaterializedView: boolean;
    updatedDailyMedian: boolean;
    updatedDailyVolume: boolean;
    calculatedPopularModels: boolean;
  };
  stats?: {
    dailyMedianRecords?: number;
    dailyVolumeRecords?: number;
    popularModelsCount?: number;
    popularModelsByIntent?: Record<string, number>;
  };
  error?: string;
}

Deno.serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const supabase = createClient(supabaseUrl, supabaseServiceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    const result: StatsResult = {
      success: true,
      timestamp: new Date().toISOString(),
      operations: {
        refreshedMaterializedView: false,
        updatedDailyMedian: false,
        updatedDailyVolume: false,
        calculatedPopularModels: false,
      },
      stats: {},
    };

    console.log("[Stats] Starting statistics calculation...");

    // 1. Refresh rolling_14d_stats materialized view
    try {
      console.log("[Stats] Refreshing rolling_14d_stats materialized view...");
      const { error: refreshError } = await supabase.rpc(
        "refresh_rolling_14d_stats"
      );

      if (refreshError) {
        console.error("[Stats] Error refreshing materialized view:", refreshError);
        throw refreshError;
      }

      result.operations.refreshedMaterializedView = true;
      console.log("[Stats] ✓ Materialized view refreshed");
    } catch (error) {
      console.error("[Stats] Failed to refresh materialized view:", error);
      throw error;
    }

    // 2. Update daily_median table
    try {
      console.log("[Stats] Updating daily_median table...");
      const { data: medianData, error: medianError } = await supabase.rpc(
        "update_daily_median"
      );

      if (medianError) {
        console.error("[Stats] Error updating daily_median:", medianError);
        throw medianError;
      }

      const medianCount = typeof medianData === "number" ? medianData : 0;
      result.operations.updatedDailyMedian = true;
      result.stats!.dailyMedianRecords = medianCount;
      console.log(`[Stats] ✓ Daily median updated (${medianCount} records)`);
    } catch (error) {
      console.error("[Stats] Failed to update daily_median:", error);
      throw error;
    }

    // 3. Update daily_volume table
    try {
      console.log("[Stats] Updating daily_volume table...");
      const { data: volumeData, error: volumeError } = await supabase.rpc(
        "update_daily_volume"
      );

      if (volumeError) {
        console.error("[Stats] Error updating daily_volume:", volumeError);
        throw volumeError;
      }

      const volumeCount = typeof volumeData === "number" ? volumeData : 0;
      result.operations.updatedDailyVolume = true;
      result.stats!.dailyVolumeRecords = volumeCount;
      console.log(`[Stats] ✓ Daily volume updated (${volumeCount} records)`);
    } catch (error) {
      console.error("[Stats] Failed to update daily_volume:", error);
      throw error;
    }

    // 4. Calculate popular models ranking snapshot for observability
    try {
      console.log("[Stats] Calculating popular models ranking...");

      const { data: popularSaleModels, error: popularSaleError } =
        await supabase.rpc("calculate_popular_models", {
          p_intent: "sale",
          p_limit: 50,
        });

      if (popularSaleError) {
        console.error(
          "[Stats] Error calculating popular sale models:",
          popularSaleError
        );
        throw popularSaleError;
      }

      result.operations.calculatedPopularModels = true;
      const popularSaleCount = popularSaleModels?.length || 0;
      result.stats!.popularModelsCount = popularSaleCount;
      result.stats!.popularModelsByIntent = {
        sale: popularSaleCount,
      };

      if (popularSaleModels && popularSaleModels.length > 0) {
        console.log(
          `[Stats] ✓ Popular models calculated (sale: ${popularSaleCount} models)`
        );
        console.log(
          "[Stats] Top 3 sale models:",
          popularSaleModels
            .slice(0, 3)
            .map((row) => `${row.normalized_key}:${row.sample_size}`)
            .join(", ")
        );
      } else {
        console.log("[Stats] ✓ Popular models calculated (no sale models found)");
      }
    } catch (error) {
      console.error("[Stats] Failed to calculate popular models:", error);
      throw error;
    }

    console.log("[Stats] ✓ All statistics calculation completed successfully");

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error) {
    console.error("[Stats] Fatal error:", error);
    const message =
      error instanceof Error
        ? error.message
        : typeof error === "string"
          ? error
          : JSON.stringify(error);

    const errorResult: StatsResult = {
      success: false,
      timestamp: new Date().toISOString(),
      operations: {
        refreshedMaterializedView: false,
        updatedDailyMedian: false,
        updatedDailyVolume: false,
        calculatedPopularModels: false,
      },
      error: message || "Unknown error occurred",
    };

    return new Response(JSON.stringify(errorResult), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
