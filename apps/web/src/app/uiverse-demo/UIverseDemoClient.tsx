'use client';

import { useState } from 'react';
import {
  PrimaryButton,
  SecondaryButton,
  IconButton,
  ToggleButton,
  SkeletonCard,
  SkeletonTable,
  Spinner,
  EmptyState,
  ErrorState,
  LoadingState
} from '@/components/uiverse';

export function UIverseDemoClient() {
  const [loading1, setLoading1] = useState(false);
  const [loading2, setLoading2] = useState(false);
  const [activeIntent, setActiveIntent] = useState<'sale' | 'wanted'>('sale');
  const [showSkeleton, setShowSkeleton] = useState(false);

  return (
    <div className="space-y-16">
      {/* Buttons Section */}
      <section>
        <SectionHeader
          title="Buttons"
          description="Interactive buttons with hover effects and loading states"
        />

        <div className="space-y-8">
          {/* Primary Buttons */}
          <ComponentGroup title="Primary Buttons">
            <div className="flex flex-wrap gap-4">
              <PrimaryButton size="sm">Small Button</PrimaryButton>
              <PrimaryButton size="md">Medium Button</PrimaryButton>
              <PrimaryButton size="lg">Large Button</PrimaryButton>
              <PrimaryButton
                loading={loading1}
                onClick={() => {
                  setLoading1(true);
                  setTimeout(() => setLoading1(false), 2000);
                }}
              >
                {loading1 ? '載入中...' : '點擊載入'}
              </PrimaryButton>
              <PrimaryButton disabled>Disabled</PrimaryButton>
            </div>
          </ComponentGroup>

          {/* Secondary Buttons */}
          <ComponentGroup title="Secondary Buttons">
            <div className="flex flex-wrap gap-4">
              <SecondaryButton variant="outlined" size="sm">
                Outlined Small
              </SecondaryButton>
              <SecondaryButton variant="outlined" size="md">
                Outlined Medium
              </SecondaryButton>
              <SecondaryButton variant="ghost" size="md">
                Ghost Button
              </SecondaryButton>
              <SecondaryButton
                variant="outlined"
                loading={loading2}
                onClick={() => {
                  setLoading2(true);
                  setTimeout(() => setLoading2(false), 2000);
                }}
              >
                {loading2 ? '載入中...' : '點擊載入'}
              </SecondaryButton>
            </div>
          </ComponentGroup>

          {/* Icon Buttons */}
          <ComponentGroup title="Icon Buttons">
            <div className="flex flex-wrap gap-4 items-center">
              <IconButton aria-label="Like" size="sm" variant="primary">
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                </svg>
              </IconButton>

              <IconButton aria-label="Arrow up" size="md" variant="primary">
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 10l7-7m0 0l7 7m-7-7v18" />
                </svg>
              </IconButton>

              <IconButton aria-label="Settings" size="lg" variant="secondary">
                <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
              </IconButton>

              <IconButton aria-label="Close" size="md" variant="ghost">
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </IconButton>
            </div>
          </ComponentGroup>

          {/* Toggle Buttons */}
          <ComponentGroup title="Toggle Buttons">
            <div className="flex flex-wrap gap-4">
              <ToggleButton
                active={activeIntent === 'sale'}
                onClick={() => setActiveIntent('sale')}
              >
                販售行情
              </ToggleButton>
              <ToggleButton
                active={activeIntent === 'wanted'}
                onClick={() => setActiveIntent('wanted')}
              >
                徵求行情
              </ToggleButton>
              <ToggleButton active={false} size="sm">
                Small Toggle
              </ToggleButton>
              <ToggleButton active={true} size="lg">
                Large Active
              </ToggleButton>
            </div>
          </ComponentGroup>
        </div>
      </section>

      {/* Loaders Section */}
      <section>
        <SectionHeader
          title="Loaders"
          description="Loading states with skeleton screens and spinners"
        />

        <div className="space-y-8">
          {/* Spinners */}
          <ComponentGroup title="Spinners">
            <div className="flex flex-wrap gap-8 items-center">
              <div className="text-center">
                <Spinner size="sm" variant="default" />
                <p className="text-xs text-slate-500 mt-2">Small</p>
              </div>
              <div className="text-center">
                <Spinner size="md" variant="default" />
                <p className="text-xs text-slate-500 mt-2">Medium</p>
              </div>
              <div className="text-center">
                <Spinner size="lg" variant="default" />
                <p className="text-xs text-slate-500 mt-2">Large</p>
              </div>
              <div className="text-center">
                <Spinner size="md" variant="dots" />
                <p className="text-xs text-slate-500 mt-2">Dots</p>
              </div>
              <div className="text-center">
                <Spinner size="md" variant="pulse" />
                <p className="text-xs text-slate-500 mt-2">Pulse</p>
              </div>
            </div>
          </ComponentGroup>

          {/* Skeleton Cards */}
          <ComponentGroup title="Skeleton Cards">
            <button
              onClick={() => setShowSkeleton(!showSkeleton)}
              className="mb-4 rounded-xl bg-slate-800 px-4 py-2 text-sm text-slate-300 hover:bg-slate-700"
            >
              {showSkeleton ? 'Hide Skeletons' : 'Show Skeletons'}
            </button>

            {showSkeleton && (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                <SkeletonCard variant="model" />
                <SkeletonCard variant="model" />
                <SkeletonCard variant="model" />
              </div>
            )}
          </ComponentGroup>

          {/* Skeleton Table */}
          <ComponentGroup title="Skeleton Table">
            {showSkeleton && (
              <div className="overflow-hidden rounded-lg border border-slate-800 bg-slate-900/40">
                <SkeletonTable rows={5} />
              </div>
            )}
          </ComponentGroup>

          {/* Skeleton Stat Cards */}
          <ComponentGroup title="Skeleton Stat Cards">
            {showSkeleton && (
              <div className="grid gap-4 grid-cols-3">
                <SkeletonCard variant="stat" />
                <SkeletonCard variant="stat" />
                <SkeletonCard variant="stat" />
              </div>
            )}
          </ComponentGroup>
        </div>
      </section>

      {/* Feedback Section */}
      <section>
        <SectionHeader
          title="Feedback Components"
          description="Empty states, error states, and loading states"
        />

        <div className="space-y-8">
          {/* Empty State */}
          <ComponentGroup title="Empty State">
            <EmptyState
              icon={
                <svg className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4" />
                </svg>
              }
              title="目前沒有數據"
              description="最近 14 天沒有販售記錄，請稍後再試或選擇其他型號。"
              action={
                <SecondaryButton variant="outlined" size="sm">
                  重新載入
                </SecondaryButton>
              }
            />
          </ComponentGroup>

          {/* Error State */}
          <ComponentGroup title="Error State">
            <ErrorState
              title="載入失敗"
              message="無法取得資料，請檢查網路連線後重試。"
              action={
                <PrimaryButton size="sm">
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                  </svg>
                  重試
                </PrimaryButton>
              }
            />
          </ComponentGroup>

          {/* Loading State */}
          <ComponentGroup title="Loading State">
            <LoadingState message="載入趨勢資料中..." />
          </ComponentGroup>
        </div>
      </section>

      {/* Usage Examples */}
      <section>
        <SectionHeader
          title="Usage Examples"
          description="Real-world component combinations"
        />

        <div className="space-y-8">
          {/* Example 1: Action Card */}
          <ComponentGroup title="Action Card">
            <div className="rounded-lg border border-slate-800 bg-slate-900/40 p-6">
              <h3 className="text-xl font-bold text-white mb-2">
                開始使用 MacShop Radar
              </h3>
              <p className="text-slate-400 mb-6">
                追蹤最新的 Apple 產品價格行情，掌握市場趨勢。
              </p>
              <div className="flex gap-3">
                <PrimaryButton>立即開始</PrimaryButton>
                <SecondaryButton variant="outlined">了解更多</SecondaryButton>
              </div>
            </div>
          </ComponentGroup>

          {/* Example 2: Filter Bar */}
          <ComponentGroup title="Filter Bar">
            <div className="rounded-lg border border-slate-800 bg-slate-900/40 p-4">
              <div className="flex flex-wrap gap-3">
                <ToggleButton active={true}>販售</ToggleButton>
                <ToggleButton active={false}>徵求</ToggleButton>
                <div className="h-px flex-1" />
                <ToggleButton active={true} size="sm">90 天</ToggleButton>
                <ToggleButton active={false} size="sm">180 天</ToggleButton>
                <ToggleButton active={false} size="sm">365 天</ToggleButton>
              </div>
            </div>
          </ComponentGroup>
        </div>
      </section>
    </div>
  );
}

function SectionHeader({ title, description }: { title: string; description: string }) {
  return (
    <div className="mb-8">
      <h2 className="text-3xl font-bold text-white mb-2">{title}</h2>
      <p className="text-slate-400">{description}</p>
    </div>
  );
}

function ComponentGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/20 p-6">
      <h3 className="text-lg font-semibold text-white mb-4">{title}</h3>
      {children}
    </div>
  );
}
