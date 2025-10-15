'use client';

import { useState, useEffect } from 'react';
import {
  ComposedChart,
  Line,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import {
  chartColors,
  tooltipStyle,
  axisStyle,
  gridStyle,
  animationDuration,
  formatPrice,
  formatDate,
  getResponsiveHeight,
  getResponsiveMargin,
} from './chartConfig';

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
 * Props for the TrendChart component
 */
export interface TrendChartProps {
  /**
   * Array of trend data points to visualize
   */
  data: TrendDataPoint[];

  /**
   * Chart height in pixels
   * @default Responsive based on viewport
   */
  height?: number;

  /**
   * Whether to show the legend
   * @default true
   */
  showLegend?: boolean;

  /**
   * Compact mode for smaller displays
   * @default false
   */
  compact?: boolean;
}

/**
 * Custom tooltip component for the trend chart
 */
const CustomTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  // Parse the date label
  const date = new Date(label);
  const formattedDate = formatDate(date, 'long');

  // Extract data from payload
  const medianData = payload.find((p: any) => p.dataKey === 'median');
  const volumeData = payload.find((p: any) => p.dataKey === 'volume');

  return (
    <div style={tooltipStyle}>
      <div className="space-y-2">
        <div className="font-semibold text-gray-900 border-b border-gray-200 pb-2">
          {formattedDate}
        </div>

        {medianData && (
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <div
                className="w-3 h-0.5 rounded"
                style={{ backgroundColor: medianData.color }}
              ></div>
              <span className="text-sm text-gray-600">中位數價格：</span>
            </div>
            <span className="text-sm font-semibold text-blue-600">
              {formatPrice(medianData.value)}
            </span>
          </div>
        )}

        {volumeData && (
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <div
                className="w-3 h-3 rounded"
                style={{ backgroundColor: volumeData.color, opacity: 0.6 }}
              ></div>
              <span className="text-sm text-gray-600">貼文數量：</span>
            </div>
            <span className="text-sm font-medium">
              {volumeData.value} 筆
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

/**
 * Custom legend component
 */
const CustomLegend = (props: any) => {
  const { payload } = props;

  return (
    <div className="flex items-center justify-center gap-6 mt-4">
      {payload.map((entry: any, index: number) => (
        <div key={`legend-${index}`} className="flex items-center gap-2">
          {entry.dataKey === 'median' ? (
            <div
              className="w-6 h-0.5 rounded"
              style={{ backgroundColor: entry.color }}
            ></div>
          ) : (
            <div
              className="w-3 h-3 rounded"
              style={{ backgroundColor: entry.color, opacity: 0.6 }}
            ></div>
          )}
          <span className="text-sm text-gray-600">{entry.value}</span>
        </div>
      ))}
    </div>
  );
};

/**
 * TrendChart component
 *
 * Displays a composed chart with:
 * - Line chart showing daily median prices over time
 * - Bar chart showing daily posting volume (overlaid)
 * - Dual Y-axes (left for price, right for volume)
 * - Interactive tooltips with date, price, and volume
 *
 * The chart is fully responsive and optimized for mobile touch interactions.
 *
 * @example
 * ```tsx
 * <TrendChart
 *   data={[
 *     { day: '2024-01-01', median: 28000, volume: 5 },
 *     { day: '2024-01-02', median: 28500, volume: 3 },
 *     { day: '2024-01-03', median: 27800, volume: 7 },
 *   ]}
 * />
 * ```
 */
export default function TrendChart({
  data,
  height,
  showLegend = true,
  compact = false,
}: TrendChartProps) {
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

  // If no data, show empty state
  if (!data || data.length === 0) {
    return (
      <div
        className="flex items-center justify-center text-gray-400"
        style={{ height: chartHeight }}
      >
        無趨勢資料
      </div>
    );
  }

  // Calculate Y-axis domains
  const prices = data.map(d => d.median).filter(p => p > 0);
  const volumes = data.map(d => d.volume);

  const minPrice = Math.min(...prices);
  const maxPrice = Math.max(...prices);
  const pricePadding = (maxPrice - minPrice) * 0.1 || maxPrice * 0.1;
  const priceDomain = [
    Math.floor(minPrice - pricePadding),
    Math.ceil(maxPrice + pricePadding),
  ];

  const maxVolume = Math.max(...volumes);
  const volumeDomain = [0, Math.ceil(maxVolume * 1.2)]; // 20% padding on top

  // Format X-axis labels based on data density
  const formatXAxis = (tickItem: string) => {
    const date = new Date(tickItem);
    if (compact || viewportWidth < 640) {
      // Show only month/day on mobile or compact mode
      return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    }
    return formatDate(date, 'short');
  };

  // Determine tick interval based on data length
  const getXAxisInterval = () => {
    if (data.length <= 30) return 'preserveStartEnd';
    if (data.length <= 90) return Math.floor(data.length / 10);
    return Math.floor(data.length / 15);
  };

  return (
    <div
      role="img"
      aria-label={`價格趨勢圖，顯示 ${data.length} 天的數據，從 ${formatDate(new Date(data[0].day), 'long')} 到 ${formatDate(new Date(data[data.length - 1].day), 'long')}`}
    >
      <ResponsiveContainer width="100%" height={chartHeight}>
        <ComposedChart
          data={data}
          margin={margin}
        >
          <CartesianGrid {...gridStyle} />

          {/* X-axis for dates */}
          <XAxis
            dataKey="day"
            {...axisStyle}
            tick={{ fill: chartColors.text.secondary, fontSize: compact ? 10 : 12 }}
            tickFormatter={formatXAxis}
            interval={getXAxisInterval()}
            angle={compact || viewportWidth < 640 ? -45 : 0}
            textAnchor={compact || viewportWidth < 640 ? 'end' : 'middle'}
            height={compact || viewportWidth < 640 ? 60 : 30}
          />

          {/* Left Y-axis for price */}
          <YAxis
            yAxisId="price"
            orientation="left"
            domain={priceDomain}
            {...axisStyle}
            tick={{ fill: chartColors.text.secondary, fontSize: compact ? 10 : 12 }}
            tickFormatter={(value) => formatPrice(value)}
            width={compact ? 60 : 80}
          />

          {/* Right Y-axis for volume */}
          <YAxis
            yAxisId="volume"
            orientation="right"
            domain={volumeDomain}
            {...axisStyle}
            tick={{ fill: chartColors.text.secondary, fontSize: compact ? 10 : 12 }}
            tickFormatter={(value) => `${value}`}
            width={compact ? 40 : 50}
          />

          <Tooltip
            content={<CustomTooltip />}
            cursor={{ stroke: chartColors.grid, strokeWidth: 1 }}
          />

          {showLegend && (
            <Legend
              content={<CustomLegend />}
              wrapperStyle={{ paddingTop: '20px' }}
            />
          )}

          {/* Bar chart for volume (behind the line) */}
          <Bar
            yAxisId="volume"
            dataKey="volume"
            fill={chartColors.secondary.main}
            opacity={0.3}
            radius={[4, 4, 0, 0]}
            name="貼文數量"
            isAnimationActive={true}
            animationDuration={animationDuration}
          />

          {/* Line chart for median price (on top) */}
          <Line
            yAxisId="price"
            type="monotone"
            dataKey="median"
            stroke={chartColors.primary.main}
            strokeWidth={3}
            dot={{
              fill: chartColors.primary.main,
              strokeWidth: 2,
              r: compact ? 3 : 4,
              stroke: '#fff',
            }}
            activeDot={{
              r: compact ? 5 : 6,
              strokeWidth: 2,
            }}
            name="中位數價格"
            isAnimationActive={true}
            animationDuration={animationDuration}
            connectNulls
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
