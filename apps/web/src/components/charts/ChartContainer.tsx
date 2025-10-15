'use client';

import { ReactNode } from 'react';

/**
 * Props for the ChartContainer component
 */
interface ChartContainerProps {
  /**
   * The chart content to render when data is available
   */
  children: ReactNode;

  /**
   * Loading state - shows skeleton when true
   */
  isLoading?: boolean;

  /**
   * Error state - shows error message when provided
   */
  error?: string | null;

  /**
   * Chart title to display above the chart
   */
  title?: string;

  /**
   * Chart description/subtitle
   */
  description?: string;

  /**
   * Custom height for the container (in pixels or CSS value)
   * @default "auto"
   */
  height?: string | number;

  /**
   * Custom CSS class name for the container
   */
  className?: string;

  /**
   * Callback function to retry loading data after an error
   */
  onRetry?: () => void;
}

/**
 * ChartContainer component
 *
 * A reusable wrapper component for charts that handles:
 * - Loading states with skeleton UI
 * - Error states with retry functionality
 * - Consistent layout and spacing
 * - Accessibility features (ARIA labels)
 *
 * @example
 * ```tsx
 * <ChartContainer
 *   title="Price Distribution"
 *   description="14-day rolling statistics"
 *   isLoading={isLoading}
 *   error={error}
 *   onRetry={refetch}
 * >
 *   <PriceDistributionChart data={data} />
 * </ChartContainer>
 * ```
 */
export default function ChartContainer({
  children,
  isLoading = false,
  error = null,
  title,
  description,
  height = 'auto',
  className = '',
  onRetry,
}: ChartContainerProps) {
  const containerStyle = {
    height: typeof height === 'number' ? `${height}px` : height,
  };

  return (
    <div
      className={`rounded-lg border border-gray-200 bg-white p-4 shadow-sm ${className}`}
      style={containerStyle}
      role="region"
      aria-label={title || 'Chart'}
    >
      {/* Header Section */}
      {(title || description) && (
        <div className="mb-4">
          {title && (
            <h3 className="text-lg font-semibold text-gray-900">{title}</h3>
          )}
          {description && (
            <p className="mt-1 text-sm text-gray-500">{description}</p>
          )}
        </div>
      )}

      {/* Content Section */}
      <div className="relative">
        {/* Loading State */}
        {isLoading && (
          <div className="flex items-center justify-center" style={{ minHeight: '300px' }}>
            <div className="space-y-4 w-full">
              {/* Skeleton UI */}
              <div className="animate-pulse space-y-3">
                <div className="h-4 bg-gray-200 rounded w-3/4"></div>
                <div className="h-4 bg-gray-200 rounded w-1/2"></div>
                <div className="h-48 bg-gray-200 rounded"></div>
                <div className="flex space-x-4">
                  <div className="h-4 bg-gray-200 rounded flex-1"></div>
                  <div className="h-4 bg-gray-200 rounded flex-1"></div>
                  <div className="h-4 bg-gray-200 rounded flex-1"></div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Error State */}
        {!isLoading && error && (
          <div
            className="flex flex-col items-center justify-center text-center"
            style={{ minHeight: '300px' }}
            role="alert"
            aria-live="polite"
          >
            <div className="rounded-full bg-red-100 p-3 mb-4">
              <svg
                className="h-6 w-6 text-red-600"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                />
              </svg>
            </div>
            <h4 className="text-lg font-semibold text-gray-900 mb-2">
              Failed to Load Chart
            </h4>
            <p className="text-sm text-gray-600 mb-4 max-w-md">
              {error}
            </p>
            {onRetry && (
              <button
                onClick={onRetry}
                className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors"
                aria-label="Retry loading chart"
              >
                <svg
                  className="h-4 w-4 mr-2"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                  />
                </svg>
                Retry
              </button>
            )}
          </div>
        )}

        {/* Chart Content */}
        {!isLoading && !error && (
          <div className="w-full">{children}</div>
        )}
      </div>
    </div>
  );
}
