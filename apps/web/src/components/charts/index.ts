/**
 * Charts module exports
 *
 * Provides chart components, configuration, and utilities for data visualization
 */

// Export chart components
export { default as ChartContainer } from './ChartContainer';
export { default as PriceDistributionChart } from './PriceDistributionChart';
export type { PriceDistributionData } from './PriceDistributionChart';
export { default as TrendChart } from './TrendChart';
export type { TrendDataPoint, TrendChartProps } from './TrendChart';

// Export chart configuration and utilities
export {
  chartColors,
  chartFonts,
  chartBreakpoints,
  chartMargins,
  tooltipStyle,
  axisStyle,
  gridStyle,
  animationDuration,
  getResponsiveHeight,
  getResponsiveMargin,
  formatPrice,
  formatCompactNumber,
  formatDate,
} from './chartConfig';
