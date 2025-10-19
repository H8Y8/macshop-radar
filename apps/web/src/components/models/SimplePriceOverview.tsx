'use client';

import { useMemo } from 'react';

/**
 * Props for SimplePriceOverview component
 */
interface SimplePriceOverviewProps {
  /**
   * Minimum price in TWD
   */
  min: number;

  /**
   * 25th percentile price in TWD
   */
  p25: number;

  /**
   * Median price in TWD
   */
  median: number;

  /**
   * 75th percentile price in TWD
   */
  p75: number;

  /**
   * Maximum price in TWD
   */
  max: number;

  /**
   * Number of samples in the dataset
   */
  sampleSize: number;
}

/**
 * SimplePriceOverview Component
 *
 * A user-friendly price visualization that replaces the complex box plot.
 * Shows price ranges in an intuitive card-based layout with clear labels.
 *
 * Design Philosophy:
 * - Avoid statistical jargon (P25, P75, etc.)
 * - Use everyday language (最低價, 建議價, 最高價)
 * - Visual hierarchy emphasizes the "reasonable price range"
 * - Color-coded zones for quick price judgment
 */
export default function SimplePriceOverview({
  min,
  p25,
  median,
  p75,
  max,
  sampleSize,
}: SimplePriceOverviewProps) {
  // Calculate price ranges
  const priceRange = max - min;
  const goodDealMax = p25;
  const fairPriceMin = p25;
  const fairPriceMax = p75;
  const expensiveMin = p75;

  // Calculate percentages for visual bar
  // Handle edge case: when all prices are the same (priceRange = 0)
  let goodDealWidth: number;
  let fairPriceWidth: number;
  let expensiveWidth: number;

  if (priceRange === 0 || priceRange < 100) {
    // If price range is 0 or too small, distribute evenly
    goodDealWidth = 33.33;
    fairPriceWidth = 33.34;
    expensiveWidth = 33.33;
  } else {
    goodDealWidth = ((goodDealMax - min) / priceRange) * 100;
    fairPriceWidth = ((fairPriceMax - fairPriceMin) / priceRange) * 100;
    expensiveWidth = ((max - expensiveMin) / priceRange) * 100;
  }

  // Format currency
  const formatPrice = (price: number) => {
    return new Intl.NumberFormat('zh-TW', {
      style: 'decimal',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(price);
  };

  return (
    <div className="space-y-6">
      {/* Main Price Card */}
      <div className="rounded-lg border border-white/5 bg-gradient-to-br from-slate-900 to-slate-950 p-6">
        <div className="text-center space-y-2">
          <div className="text-sm text-slate-400">建議成交價</div>
          <div className="text-5xl font-bold text-white">
            ${formatPrice(median)}
          </div>
          <div className="text-sm text-slate-500">
            基於最近 14 天的 {sampleSize} 筆交易
          </div>
        </div>
      </div>

      {/* Price Range Visualization */}
      <div className="rounded-lg border border-white/5 bg-slate-900/40 p-6 space-y-6">
        <div>
          <h3 className="text-lg font-semibold text-white mb-1">價格區間分布</h3>
          <p className="text-sm text-slate-400">了解市場價格範圍，判斷物件是否划算</p>
        </div>

        {/* Visual Price Bar */}
        <div className="relative">
          {/* Background bar */}
          <div className="h-12 rounded-full overflow-hidden flex bg-slate-800/50">
            {/* Good Deal Zone - Green */}
            <div
              className="bg-gradient-to-r from-emerald-500/80 to-emerald-400/80 flex items-center justify-center"
              style={{ width: `${goodDealWidth}%` }}
            >
              <span className="text-xs font-medium text-white/90 px-2">便宜</span>
            </div>

            {/* Fair Price Zone - Blue */}
            <div
              className="bg-gradient-to-r from-blue-500/80 to-blue-400/80 flex items-center justify-center relative"
              style={{ width: `${fairPriceWidth}%` }}
            >
              <span className="text-xs font-medium text-white/90 px-2">合理範圍</span>
              {/* Median marker */}
              <div
                className="absolute top-0 bottom-0 w-1 bg-white shadow-sm"
                style={{
                  left: `${((median - fairPriceMin) / (fairPriceMax - fairPriceMin)) * 100}%`
                }}
              >
                <div className="absolute -top-6 left-1/2 -translate-x-1/2 whitespace-nowrap text-xs font-semibold text-white">
                  ↓ 中位數
                </div>
              </div>
            </div>

            {/* Expensive Zone - Rose */}
            <div
              className="bg-gradient-to-r from-rose-500/80 to-rose-400/80 flex items-center justify-center"
              style={{ width: `${expensiveWidth}%` }}
            >
              <span className="text-xs font-medium text-white/90 px-2">偏貴</span>
            </div>
          </div>

          {/* Price labels below bar */}
          <div className="flex justify-between mt-3 text-xs">
            <div className="text-slate-400">
              <span className="block text-slate-500">最低</span>
              <span className="font-semibold text-emerald-400">${formatPrice(min)}</span>
            </div>
            <div className="text-slate-400 text-center">
              <span className="block text-slate-500">大多數人的成交價</span>
              <span className="font-semibold text-blue-400">${formatPrice(p25)} - ${formatPrice(p75)}</span>
            </div>
            <div className="text-slate-400 text-right">
              <span className="block text-slate-500">最高</span>
              <span className="font-semibold text-rose-400">${formatPrice(max)}</span>
            </div>
          </div>
        </div>

        {/* Price Cards Grid */}
        <div className="grid grid-cols-3 gap-3">
          {/* Good Deal Card */}
          <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/20 p-4 text-center">
            <div className="text-xs text-emerald-400 mb-1">便宜價</div>
            <div className="text-sm font-semibold text-emerald-300">
              ≤ ${formatPrice(goodDealMax)}
            </div>
          </div>

          {/* Fair Price Card */}
          <div className="rounded-2xl bg-blue-500/10 border border-blue-500/20 p-4 text-center">
            <div className="text-xs text-blue-400 mb-1">合理價</div>
            <div className="text-sm font-semibold text-blue-300">
              ${formatPrice(fairPriceMin)}-{formatPrice(fairPriceMax)}
            </div>
          </div>

          {/* Expensive Card */}
          <div className="rounded-2xl bg-rose-500/10 border border-rose-500/20 p-4 text-center">
            <div className="text-xs text-rose-400 mb-1">偏高價</div>
            <div className="text-sm font-semibold text-rose-300">
              ≥ ${formatPrice(expensiveMin)}
            </div>
          </div>
        </div>

        {/* Helpful tip */}
        <div className="rounded-2xl bg-slate-800/50 border border-slate-700/50 p-4 flex items-start gap-3">
          <div className="flex-shrink-0 w-6 h-6 rounded-full bg-blue-500/20 flex items-center justify-center">
            <svg className="w-4 h-4 text-blue-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <div className="flex-1">
            <div className="text-sm font-medium text-slate-300 mb-1">如何判斷價格？</div>
            <div className="text-xs text-slate-400 leading-relaxed">
              <span className="text-emerald-400 font-medium">便宜價</span>：比 75% 的人賣得更便宜，值得考慮<br/>
              <span className="text-blue-400 font-medium">合理價</span>：50% 的人都在這個範圍成交<br/>
              <span className="text-rose-400 font-medium">偏高價</span>：比 75% 的人賣得更貴，需謹慎考慮
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
