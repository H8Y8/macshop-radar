/**
 * Shared chart configuration and theme settings for Recharts components
 * Provides consistent styling, colors, and responsive settings across all charts
 */

/**
 * Chart color palette matching Tailwind CSS theme
 */
export const chartColors = {
  // Primary colors for main data series
  primary: {
    main: '#3b82f6', // blue-500
    light: '#60a5fa', // blue-400
    dark: '#2563eb', // blue-600
  },

  // Secondary colors for additional data series
  secondary: {
    main: '#8b5cf6', // violet-500
    light: '#a78bfa', // violet-400
    dark: '#7c3aed', // violet-600
  },

  // Accent colors for highlights and special data points
  accent: {
    main: '#06b6d4', // cyan-500
    light: '#22d3ee', // cyan-400
    dark: '#0891b2', // cyan-600
  },

  // Status colors for positive/negative/neutral indicators
  status: {
    positive: '#10b981', // green-500
    negative: '#ef4444', // red-500
    neutral: '#6b7280', // gray-500
  },

  // Grid and axis colors
  grid: '#e5e7eb', // gray-200
  axis: '#9ca3af', // gray-400

  // Background and text colors
  background: '#ffffff',
  text: {
    primary: '#111827', // gray-900
    secondary: '#6b7280', // gray-500
  },
} as const;

/**
 * Font configuration for chart text elements
 */
export const chartFonts = {
  family: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  size: {
    xs: 10,
    sm: 12,
    md: 14,
    lg: 16,
    xl: 18,
  },
  weight: {
    normal: 400,
    medium: 500,
    semibold: 600,
    bold: 700,
  },
} as const;

/**
 * Responsive breakpoints for chart dimensions
 */
export const chartBreakpoints = {
  mobile: 640,
  tablet: 768,
  desktop: 1024,
} as const;

/**
 * Default chart margin configuration (in pixels)
 */
export const chartMargins = {
  mobile: { top: 10, right: 10, bottom: 20, left: 0 },
  tablet: { top: 15, right: 20, bottom: 30, left: 10 },
  desktop: { top: 20, right: 30, bottom: 40, left: 20 },
} as const;

/**
 * Get responsive chart height based on viewport width
 */
export const getResponsiveHeight = (viewportWidth: number): number => {
  if (viewportWidth < chartBreakpoints.mobile) {
    return 250;
  } else if (viewportWidth < chartBreakpoints.tablet) {
    return 300;
  } else if (viewportWidth < chartBreakpoints.desktop) {
    return 350;
  }
  return 400;
};

/**
 * Get responsive chart margin based on viewport width
 */
export const getResponsiveMargin = (viewportWidth: number) => {
  if (viewportWidth < chartBreakpoints.mobile) {
    return chartMargins.mobile;
  } else if (viewportWidth < chartBreakpoints.tablet) {
    return chartMargins.tablet;
  }
  return chartMargins.desktop;
};

/**
 * Default tooltip styling configuration
 */
export const tooltipStyle = {
  backgroundColor: 'rgba(255, 255, 255, 0.96)',
  border: `1px solid ${chartColors.grid}`,
  borderRadius: '8px',
  padding: '12px',
  boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)',
  fontSize: chartFonts.size.sm,
  fontFamily: chartFonts.family,
  color: chartColors.text.primary,
} as const;

/**
 * Default axis styling configuration
 */
export const axisStyle = {
  fontSize: chartFonts.size.sm,
  fontFamily: chartFonts.family,
  fill: chartColors.text.secondary,
} as const;

/**
 * Default grid styling configuration
 */
export const gridStyle = {
  stroke: chartColors.grid,
  strokeDasharray: '3 3',
} as const;

/**
 * Animation duration for chart transitions (in milliseconds)
 */
export const animationDuration = 300;

/**
 * Format price in TWD with thousand separators
 */
export const formatPrice = (value: number): string => {
  return `$${value.toLocaleString('en-US')}`;
};

/**
 * Format compact number (e.g., 1000 -> 1K, 1000000 -> 1M)
 */
export const formatCompactNumber = (value: number): string => {
  if (value >= 1000000) {
    return `${(value / 1000000).toFixed(1)}M`;
  } else if (value >= 1000) {
    return `${(value / 1000).toFixed(1)}K`;
  }
  return value.toString();
};

/**
 * Format date for chart axes (e.g., "Jan 15" or "2024-01-15")
 */
export const formatDate = (date: Date | string, format: 'short' | 'long' = 'short'): string => {
  const dateObj = typeof date === 'string' ? new Date(date) : date;

  if (format === 'short') {
    return dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }
  return dateObj.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
};
