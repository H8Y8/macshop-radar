/**
 * Performance Benchmark Script for Stats Queries
 *
 * Purpose: Test the performance improvements from optimization sprint
 * - Database aggregation (Day 1)
 * - Pre-computed columns (Day 2)
 * - Query result caching (Day 3)
 * - String parsing cache (Day 4)
 *
 * Usage: cd apps/web && pnpm tsx ../../scripts/benchmark-stats.ts
 *
 * Created: 2025-10-23 (Performance Optimization Sprint 1 - Day 4)
 */

import { config } from 'dotenv';
import { resolve } from 'path';
import { performance } from 'perf_hooks';

// Load environment variables from apps/web/.env.local
config({ path: resolve(process.cwd(), '.env.local') });

// Import query functions
import { fetchPopularModelsByModel } from '../apps/web/src/lib/statsQueries';
import { clearStatsCache, getCacheStats } from '../apps/web/src/lib/cache';

async function benchmark() {
  console.log('🔥 MacShop Radar - Statistics Query Benchmark\n');
  console.log('Testing: fetchPopularModelsByModel()\n');
  console.log('='.repeat(60));

  // Check if Redis is configured
  const cacheStats = await getCacheStats();
  if (cacheStats.available) {
    console.log('✅ Redis cache available');
    console.log(`📊 Current cache keys: ${cacheStats.keyCount || 0}`);

    // Clear cache for accurate cold query test
    console.log('🧹 Clearing cache for accurate benchmarking...\n');
    await clearStatsCache();
  } else {
    console.log('⚠️  Redis cache not configured - testing without cache');
    console.log('💡 Set REDIS_URL and REDIS_TOKEN to test caching\n');
  }

  console.log('='.repeat(60));
  console.log('\n📈 Running benchmark tests...\n');

  // Test 1: Cold query (no cache)
  console.log('Test 1: Cold query (first call, cache miss)');
  const start1 = performance.now();
  const result1 = await fetchPopularModelsByModel('sale', 6);
  const time1 = performance.now() - start1;
  console.log(`  ⏱️  Time: ${time1.toFixed(2)}ms`);
  console.log(`  📦 Models returned: ${result1.items.length}`);
  console.log(`  📅 Generated at: ${result1.generatedAt}\n`);

  // Test 2: Warm query (with cache - if available)
  console.log('Test 2: Warm query (immediate re-call, cache hit)');
  const start2 = performance.now();
  const result2 = await fetchPopularModelsByModel('sale', 6);
  const time2 = performance.now() - start2;
  console.log(`  ⏱️  Time: ${time2.toFixed(2)}ms`);
  console.log(`  📦 Models returned: ${result2.items.length}`);

  if (cacheStats.available) {
    const speedup = ((1 - time2 / time1) * 100);
    console.log(`  🚀 Cache speedup: ${speedup.toFixed(1)}%`);
  }
  console.log();

  // Test 3: Different intent
  console.log('Test 3: Different intent (wanted posts)');
  const start3 = performance.now();
  const result3 = await fetchPopularModelsByModel('wanted', 6);
  const time3 = performance.now() - start3;
  console.log(`  ⏱️  Time: ${time3.toFixed(2)}ms`);
  console.log(`  📦 Models returned: ${result3.items.length}\n`);

  // Test 4: Repeat warm query
  console.log('Test 4: Repeat warm query for "sale"');
  const start4 = performance.now();
  await fetchPopularModelsByModel('sale', 6);
  const time4 = performance.now() - start4;
  console.log(`  ⏱️  Time: ${time4.toFixed(2)}ms\n`);

  // Summary
  console.log('='.repeat(60));
  console.log('\n📊 Benchmark Summary\n');
  console.log(`Cold query (cache miss):     ${time1.toFixed(2)}ms`);
  console.log(`Warm query (cache hit):      ${time2.toFixed(2)}ms`);
  console.log(`Different intent query:      ${time3.toFixed(2)}ms`);
  console.log(`Repeat warm query:           ${time4.toFixed(2)}ms`);

  if (cacheStats.available) {
    console.log(`\n🚀 Average cache speedup: ${((1 - (time2 + time4) / 2 / time1) * 100).toFixed(1)}%`);
  }

  console.log('\n✅ Benchmark complete!');
  console.log('\n💡 Expected results (with all optimizations):');
  console.log('   - Cold query: ~200ms (database aggregation)');
  console.log('   - Warm query: ~40ms (Redis cache hit)');
  console.log('   - Cache speedup: ~80%');
  console.log('\n📝 Compare these results to pre-optimization baseline:');
  console.log('   - Legacy query: ~1200ms (JavaScript aggregation)');
  console.log('   - Overall improvement: ~67% faster (cold) / ~97% faster (warm)');
  console.log();
}

// Run benchmark
benchmark()
  .then(() => {
    console.log('👋 Exiting...');
    process.exit(0);
  })
  .catch((error) => {
    console.error('❌ Benchmark failed:', error);
    process.exit(1);
  });
