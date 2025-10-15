'use client';

import { useState, useEffect } from 'react';
import {
  ComposedChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
  Rectangle,
} from 'recharts';
import {
  chartColors,
  tooltipStyle,
  axisStyle,
  gridStyle,
  animationDuration,
  formatPrice,
  getResponsiveHeight,
  getResponsiveMargin,
} from './chartConfig';

/**
 * Props for the PriceDistributionChart component
 */
export interface PriceDistributionData {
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

interface PriceDistributionChartProps {
  /**
   * Price distribution data for the box plot
   */
  data: PriceDistributionData;

  /**
   * Chart height in pixels
   * @default Responsive based on viewport
   */
  height?: number;

  /**
   * Whether to show the chart in compact mode
   * @default false
   */
  compact?: boolean;
}

/**
 * Custom box plot shape component for Recharts
 */
const BoxPlotShape = (props: any) => {
  const { x, y, width, height, payload } = props;

  if (!payload) return null;

  const { min, p25, median, p75, max } = payload;

  // Calculate pixel positions based on chart scale
  // The y coordinate represents the top of the chart area
  // We need to calculate positions relative to the price range
  const priceRange = max - min;
  const chartHeight = height;

  // Calculate Y positions (inverted because SVG Y increases downward)
  const minY = y + chartHeight;
  const p25Y = y + ((max - p25) / priceRange) * chartHeight;
  const medianY = y + ((max - median) / priceRange) * chartHeight;
  const p75Y = y + ((max - p75) / priceRange) * chartHeight;
  const maxY = y;

  const centerX = x + width / 2;
  const boxWidth = Math.min(width * 0.6, 80);
  const whiskerWidth = boxWidth / 3;

  return (
    <g>
      {/* Whisker line from min to p25 */}
      <line
        x1={centerX}
        y1={minY}
        x2={centerX}
        y2={p25Y}
        stroke={chartColors.primary.dark}
        strokeWidth={2}
        strokeDasharray="4 2"
      />

      {/* Min cap */}
      <line
        x1={centerX - whiskerWidth / 2}
        y1={minY}
        x2={centerX + whiskerWidth / 2}
        y2={minY}
        stroke={chartColors.primary.dark}
        strokeWidth={2}
      />

      {/* IQR Box (p25 to p75) */}
      <rect
        x={centerX - boxWidth / 2}
        y={p75Y}
        width={boxWidth}
        height={p25Y - p75Y}
        fill={chartColors.primary.light}
        stroke={chartColors.primary.main}
        strokeWidth={2}
        rx={4}
        opacity={0.8}
      />

      {/* Median line */}
      <line
        x1={centerX - boxWidth / 2}
        y1={medianY}
        x2={centerX + boxWidth / 2}
        y2={medianY}
        stroke={chartColors.primary.dark}
        strokeWidth={3}
      />

      {/* Whisker line from p75 to max */}
      <line
        x1={centerX}
        y1={p75Y}
        x2={centerX}
        y2={maxY}
        stroke={chartColors.primary.dark}
        strokeWidth={2}
        strokeDasharray="4 2"
      />

      {/* Max cap */}
      <line
        x1={centerX - whiskerWidth / 2}
        y1={maxY}
        x2={centerX + whiskerWidth / 2}
        y2={maxY}
        stroke={chartColors.primary.dark}
        strokeWidth={2}
      />

      {/* Legend markers */}
      <text
        x={centerX + boxWidth / 2 + 12}
        y={medianY}
        fill={chartColors.text.secondary}
        fontSize={12}
        dominantBaseline="middle"
      >
        中位數
      </text>
      <text
        x={centerX + boxWidth / 2 + 12}
        y={p75Y}
        fill={chartColors.text.secondary}
        fontSize={11}
        dominantBaseline="middle"
      >
        P75
      </text>
      <text
        x={centerX + boxWidth / 2 + 12}
        y={p25Y}
        fill={chartColors.text.secondary}
        fontSize={11}
        dominantBaseline="middle"
      >
        P25
      </text>
    </g>
  );
};

/**
 * Custom tooltip component for the box plot
 */
const CustomTooltip = ({ active, payload }: any) => {
  if (!active || !payload || !payload[0]) {
    return null;
  }

  const data = payload[0].payload as PriceDistributionData;

  return (
    <div style={tooltipStyle}>
      <div className="space-y-2">
        <div className="font-semibold text-gray-900 border-b border-gray-200 pb-2">
          14天價格分佈
        </div>

        <div className="space-y-1 text-sm">
          <div className="flex justify-between gap-4">
            <span className="text-gray-600">最高價：</span>
            <span className="font-semibold text-red-600">{formatPrice(data.max)}</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-gray-600">75分位數：</span>
            <span className="font-medium">{formatPrice(data.p75)}</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-gray-600">中位數：</span>
            <span className="font-semibold text-blue-600">{formatPrice(data.median)}</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-gray-600">25分位數：</span>
            <span className="font-medium">{formatPrice(data.p25)}</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-gray-600">最低價：</span>
            <span className="font-semibold text-green-600">{formatPrice(data.min)}</span>
          </div>
        </div>

        <div className="border-t border-gray-200 pt-2 text-xs text-gray-500">
          樣本數量：{data.sampleSize} 筆
        </div>
      </div>
    </div>
  );
};

/**
 * PriceDistributionChart component
 *
 * Displays a box plot (box-and-whisker chart) showing the price distribution
 * over a 14-day rolling window. The chart visualizes:
 * - Minimum and maximum prices (whiskers)
 * - 25th and 75th percentiles (box boundaries)
 * - Median price (thick line in the middle)
 *
 * The chart is responsive and includes interactive tooltips with detailed statistics.
 *
 * @example
 * ```tsx
 * <PriceDistributionChart
 *   data={{
 *     min: 25000,
 *     p25: 27000,
 *     median: 28500,
 *     p75: 30000,
 *     max: 32000,
 *     sampleSize: 45
 *   }}
 * />
 * ```
 */
export default function PriceDistributionChart({
  data,
  height,
  compact = false,
}: PriceDistributionChartProps) {
  const [viewportWidth, setViewportWidth] = useState(1024);

  // Track viewport width for responsive sizing
  useEffect(() => {
    const handleResize = () => setViewportWidth(window.innerWidth);
    handleResize(); // Initial size
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const chartHeight = height ?? getResponsiveHeight(viewportWidth);
  const margin = getResponsiveMargin(viewportWidth);

  // Prepare data in a format Recharts expects
  // We use a single data point because it's a box plot
  const chartData = [
    {
      name: '價格分佈',
      ...data,
    },
  ];

  // Calculate domain with some padding
  const padding = (data.max - data.min) * 0.1;
  const domain = [
    Math.floor(data.min - padding),
    Math.ceil(data.max + padding),
  ];

  return (
    <div
      role="img"
      aria-label={`價格分佈圖：最低 ${formatPrice(data.min)}，中位數 ${formatPrice(data.median)}，最高 ${formatPrice(data.max)}`}
    >
      <ResponsiveContainer width="100%" height={chartHeight}>
        <ComposedChart
          data={chartData}
          margin={margin}
        >
          <CartesianGrid {...gridStyle} />
          <XAxis
            dataKey="name"
            {...axisStyle}
            tick={{ fill: chartColors.text.secondary }}
          />
          <YAxis
            domain={domain}
            {...axisStyle}
            tick={{ fill: chartColors.text.secondary }}
            tickFormatter={(value) => formatPrice(value)}
          />
          <Tooltip content={<CustomTooltip />} cursor={false} />

          {/* Invisible bar to set up the chart structure */}
          <Bar
            dataKey="max"
            fill="transparent"
            shape={<BoxPlotShape />}
            isAnimationActive={true}
            animationDuration={animationDuration}
          />
        </ComposedChart>
      </ResponsiveContainer>

      {/* Legend */}
      {!compact && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-4 text-sm text-gray-600">
          <div className="flex items-center gap-2">
            <div className="h-3 w-3 rounded border-2 border-blue-500 bg-blue-300"></div>
            <span>盒子 = 25%-75% 區間</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="h-0.5 w-6 bg-blue-700"></div>
            <span>粗線 = 中位數</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="h-0.5 w-6 border-t-2 border-dashed border-blue-700"></div>
            <span>鬚線 = 最小/最大值</span>
          </div>
        </div>
      )}
    </div>
  );
}
