'use client';

import clsx from 'clsx';

export interface SkeletonProps {
  className?: string;
  variant?: 'text' | 'circular' | 'rectangular';
  width?: string | number;
  height?: string | number;
  shimmer?: boolean;
}

export function Skeleton({
  className,
  variant = 'rectangular',
  width,
  height,
  shimmer = true,
}: SkeletonProps) {
  const variantClasses = {
    text: 'rounded',
    circular: 'rounded-full',
    rectangular: 'rounded-lg',
  };

  return (
    <div
      className={clsx(
        'bg-slate-200 dark:bg-slate-800',
        shimmer && 'animate-shimmer bg-gradient-to-r from-slate-200 via-slate-300 to-slate-200 bg-[length:200%_100%] dark:from-slate-800 dark:via-slate-700 dark:to-slate-800',
        variantClasses[variant],
        className
      )}
      style={{
        width: typeof width === 'number' ? `${width}px` : width,
        height: typeof height === 'number' ? `${height}px` : height,
      }}
      aria-label="載入中"
      role="status"
    />
  );
}

// Pre-configured skeleton variants for common use cases
export function TextSkeleton({ lines = 1, className }: { lines?: number; className?: string }) {
  return (
    <div className={clsx('space-y-2', className)}>
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton
          key={i}
          variant="text"
          height={16}
          className={i === lines - 1 ? 'w-3/4' : 'w-full'}
        />
      ))}
    </div>
  );
}

export function AvatarSkeleton({ size = 40 }: { size?: number }) {
  return <Skeleton variant="circular" width={size} height={size} />;
}

export function CardSkeleton({ className }: { className?: string }) {
  return (
    <div className={clsx('rounded-2xl border border-slate-200 bg-white/80 p-4 dark:border-slate-800 dark:bg-slate-900/40', className)}>
      <div className="flex items-start gap-3">
        <AvatarSkeleton size={48} />
        <div className="flex-1 space-y-2">
          <Skeleton variant="text" height={20} className="w-3/4" />
          <Skeleton variant="text" height={16} className="w-1/2" />
        </div>
      </div>
      <div className="mt-4 space-y-2">
        <TextSkeleton lines={2} />
      </div>
    </div>
  );
}

export function TableRowSkeleton({ columns = 7 }: { columns?: number }) {
  return (
    <tr className="border-b border-slate-100 dark:border-slate-800/50">
      {Array.from({ length: columns }).map((_, i) => (
        <td key={i} className="px-5 py-4">
          <Skeleton variant="text" height={16} className={i === 0 ? 'w-32' : 'w-20'} />
        </td>
      ))}
    </tr>
  );
}

export function StatsCardSkeleton() {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white/80 p-6 text-center backdrop-blur-sm dark:border-white/10 dark:bg-slate-900/60">
      <Skeleton variant="text" height={14} className="mx-auto mb-2 w-24" />
      <Skeleton variant="text" height={32} className="mx-auto w-16" />
      <Skeleton variant="text" height={12} className="mx-auto mt-2 w-20" />
    </div>
  );
}
