'use client';

import { useState, useEffect, useMemo, memo } from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
} from 'recharts';
import {
  chartColors,
  tooltipStyle,
  axisStyle,
  gridStyle,
  animationDuration,
  getResponsiveHeight,
  getResponsiveMargin,
} from '../charts/chartConfig';
import { formatPrice, formatDate } from '@/lib/formatters';

/**
 * Single data point in the trend series
 */
export interface TrendDataPoint {
  /**
   * Date in YYYY-MM-DD format
   */
  day: string;

  /**
   * Daily median price in TWD
   */
  median: number;

  /**
   * Number of listings on that day
   */
  volume: number;
}

/**
 * Props for the SimpleTrendChart component
 */
export interface SimpleTrendChartProps {
  /**
   * Array of trend data points to visualize
   */
  data: TrendDataPoint[];

  /**
   * Chart height in pixels
   * @default Responsive based on viewport
   */
  height?: number;
}

/**
 * Trend direction indicator
 */
type TrendDirection = 'rising' | 'falling' | 'stable';

/**
 * Custom tooltip component (memoized for performance)
 */
const CustomTooltip = memo(function CustomTooltip({ active, payload, label }: any) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const date = new Date(label);
  const formattedDate = formatDate(date, 'long');
  const price = payload[0].value;

  return (
    <div style={tooltipStyle}>
      <div className="space-y-2">
        <div className="font-semibold text-gray-900 border-b border-gray-200 pb-2">
          {formattedDate}
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-sm text-gray-600">中位數價格</span>
          <span className="text-lg font-semibold text-blue-600">
            {formatPrice(price)}
          </span>
        </div>
      </div>
    </div>
  );
});

// Trend indicator configuration (extracted as constant for better performance)
const TREND_CONFIG = {
  rising: {
    icon: '↗',
    color: 'text-rose-400',
    bg: 'bg-rose-500/10',
    border: 'border-rose-500/20',
    label: '價格上漲',
    description: '最近價格呈上升趨勢',
  },
  falling: {
    icon: '↘',
    color: 'text-emerald-400',
    bg: 'bg-emerald-500/10',
    border: 'border-emerald-500/20',
    label: '價格下跌',
    description: '最近價格呈下降趨勢',
  },
  stable: {
    icon: '→',
    color: 'text-blue-400',
    bg: 'bg-blue-500/10',
    border: 'border-blue-500/20',
    label: '價格穩定',
    description: '最近價格波動不大',
  },
} as const;

/**
 * SimpleTrendChart Component
 *
 * A simplified trend chart that focuses on price movement only.
 * Removes the complexity of dual Y-axes and volume bars.
 *
 * Key Features:
 * - Single line chart showing price trends
 * - Clear trend direction indicator
 * - Simple trend analysis in plain language
 * - Reference line for average price
 * - Responsive and touch-friendly
 */
export default function SimpleTrendChart({
  data,
  height,
}: SimpleTrendChartProps) {
  const [viewportWidth, setViewportWidth] = useState(1024);

  // Track viewport width for responsive sizing
  useEffect(() => {
    const handleResize = () => setViewportWidth(window.innerWidth);
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const chartHeight = height ?? getResponsiveHeight(viewportWidth);
  const margin = getResponsiveMargin(viewportWidth);
  const isMobile = viewportWidth < 640;

  // Calculate trend direction and statistics
  const trendAnalysis = useMemo(() => {
    if (!data || data.length < 2) {
      return {
        direction: 'stable' as TrendDirection,
        change: 0,
        changePercent: 0,
        average: 0,
        minPrice: 0,
        maxPrice: 0,
      };
    }

    const prices = data.map(d => d.median).filter(p => p > 0);
    const average = prices.reduce((a, b) => a + b, 0) / prices.length;
    const minPrice = Math.min(...prices);
    const maxPrice = Math.max(...prices);

    // Compare first week vs last week for trend direction
    const firstWeekData = data.slice(0, Math.min(7, Math.floor(data.length / 2)));
    const lastWeekData = data.slice(-Math.min(7, Math.floor(data.length / 2)));

    const firstWeekAvg = firstWeekData.reduce((sum, d) => sum + d.median, 0) / firstWeekData.length;
    const lastWeekAvg = lastWeekData.reduce((sum, d) => sum + d.median, 0) / lastWeekData.length;

    const change = lastWeekAvg - firstWeekAvg;
    const changePercent = (change / firstWeekAvg) * 100;

    // Determine trend direction (threshold: 2%)
    let direction: TrendDirection = 'stable';
    if (Math.abs(changePercent) > 2) {
      direction = changePercent > 0 ? 'rising' : 'falling';
    }

    return {
      direction,
      change,
      changePercent,
      average,
      minPrice,
      maxPrice,
    };
  }, [data]);

  // If no data, show empty state
  if (!data || data.length === 0) {
    return (
      <div
        className="flex items-center justify-center text-slate-400 rounded-lg border border-slate-800 bg-slate-900/40"
        style={{ height: chartHeight }}
      >
        無趨勢資料
      </div>
    );
  }

  // Calculate Y-axis domain with padding
  const prices = data.map(d => d.median).filter(p => p > 0);
  const minPrice = Math.min(...prices);
  const maxPrice = Math.max(...prices);
  const pricePadding = (maxPrice - minPrice) * 0.15 || maxPrice * 0.1;
  const priceDomain = [
    Math.floor(minPrice - pricePadding),
    Math.ceil(maxPrice + pricePadding),
  ];

  // Format X-axis labels
  const formatXAxis = (tickItem: string) => {
    const date = new Date(tickItem);
    if (isMobile) {
      return date.toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric' });
    }
    return date.toLocaleDateString('zh-TW', { month: 'short', day: 'numeric' });
  };

  // Determine tick interval
  const getXAxisInterval = () => {
    if (data.length <= 30) return 'preserveStartEnd';
    if (data.length <= 90) return Math.floor(data.length / 8);
    return Math.floor(data.length / 12);
  };

  // Use the extracted TREND_CONFIG constant
  const currentTrend = TREND_CONFIG[trendAnalysis.direction];

  return (
    <div className="space-y-4">
      {/* Trend Summary Card */}
      <div className={`rounded-md ${currentTrend.bg} border ${currentTrend.border} p-4`}>
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className={`text-3xl ${currentTrend.color}`}>
              {currentTrend.icon}
            </div>
            <div>
              <div className={`text-sm font-semibold ${currentTrend.color}`}>
                {currentTrend.label}
              </div>
              <div className="text-xs text-slate-400 mt-0.5">
                {currentTrend.description}
              </div>
            </div>
          </div>
          <div className="text-right">
            <div className={`text-lg font-bold ${currentTrend.color}`}>
              {trendAnalysis.changePercent > 0 ? '+' : ''}
              {trendAnalysis.changePercent.toFixed(1)}%
            </div>
            <div className="text-xs text-slate-500">
              {trendAnalysis.change > 0 ? '+' : ''}
              {formatPrice(Math.abs(trendAnalysis.change))}
            </div>
          </div>
        </div>
      </div>

      {/* Chart */}
      <div className="rounded-lg border border-white/5 bg-slate-900/40 p-4">
        <ResponsiveContainer width="100%" height={chartHeight}>
          <LineChart
            data={data}
            margin={margin}
          >
            <CartesianGrid {...gridStyle} />

            <XAxis
              dataKey="day"
              {...axisStyle}
              tick={{ fill: chartColors.text.secondary, fontSize: isMobile ? 10 : 12 }}
              tickFormatter={formatXAxis}
              interval={getXAxisInterval()}
              angle={isMobile ? -45 : 0}
              textAnchor={isMobile ? 'end' : 'middle'}
              height={isMobile ? 60 : 30}
            />

            <YAxis
              domain={priceDomain}
              {...axisStyle}
              tick={{ fill: chartColors.text.secondary, fontSize: isMobile ? 10 : 12 }}
              tickFormatter={(value) => formatPrice(value)}
              width={isMobile ? 60 : 80}
            />

            <Tooltip
              content={<CustomTooltip />}
              cursor={{ stroke: chartColors.grid, strokeWidth: 1, strokeDasharray: '5 5' }}
            />

            {/* Average price reference line */}
            <ReferenceLine
              y={trendAnalysis.average}
              stroke={chartColors.text.secondary}
              strokeDasharray="3 3"
              strokeOpacity={0.3}
              label={{
                value: `平均 ${formatPrice(trendAnalysis.average)}`,
                fill: chartColors.text.secondary,
                fontSize: 11,
                position: 'right',
              }}
            />

            {/* Main price line */}
            <Line
              type="monotone"
              dataKey="median"
              stroke={
                trendAnalysis.direction === 'rising'
                  ? '#f87171' // rose-400
                  : trendAnalysis.direction === 'falling'
                  ? '#34d399' // emerald-400
                  : '#60a5fa' // blue-400
              }
              strokeWidth={3}
              dot={{
                fill:
                  trendAnalysis.direction === 'rising'
                    ? '#f87171'
                    : trendAnalysis.direction === 'falling'
                    ? '#34d399'
                    : '#60a5fa',
                strokeWidth: 2,
                r: isMobile ? 2 : 3,
                stroke: '#0f172a', // slate-950
              }}
              activeDot={{
                r: isMobile ? 5 : 6,
                strokeWidth: 2,
                stroke: '#fff',
              }}
              isAnimationActive={true}
              animationDuration={animationDuration}
              connectNulls
            />
          </LineChart>
        </ResponsiveContainer>

        {/* Simple stats below chart */}
        <div className="flex items-center justify-between mt-4 pt-4 border-t border-slate-800">
          <div className="text-center flex-1">
            <div className="text-xs text-slate-500">最低價</div>
            <div className="text-sm font-semibold text-emerald-400">
              {formatPrice(trendAnalysis.minPrice)}
            </div>
          </div>
          <div className="text-center flex-1 border-x border-slate-800">
            <div className="text-xs text-slate-500">平均價</div>
            <div className="text-sm font-semibold text-blue-400">
              {formatPrice(trendAnalysis.average)}
            </div>
          </div>
          <div className="text-center flex-1">
            <div className="text-xs text-slate-500">最高價</div>
            <div className="text-sm font-semibold text-rose-400">
              {formatPrice(trendAnalysis.maxPrice)}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
