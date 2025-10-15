'use client';

import { Suspense } from 'react';
import type { ListingPreview } from "@/types/listings";
import type { PopularModelSummary } from "@/types/stats";
import { ListingsSection } from "./ListingsSection";
import { FilterPanel } from "./FilterPanel";

interface ClientWrapperProps {
  saleLatest: ListingPreview[];
  wantedLatest: ListingPreview[];
  saleCursor?: string;
  wantedCursor?: string;
}

function FilterAndListings({ saleLatest, wantedLatest, saleCursor, wantedCursor }: ClientWrapperProps) {
  return (
    <>
      <FilterPanel />
      <ListingsSection
        initialSaleListings={saleLatest}
        initialWantedListings={wantedLatest}
        initialSaleCursor={saleCursor}
        initialWantedCursor={wantedCursor}
      />
    </>
  );
}

export function ClientWrapper(props: ClientWrapperProps) {
  return (
    <Suspense fallback={
      <div className="space-y-4">
        <div className="rounded-3xl border border-white/5 bg-slate-900/40 p-4">
          <div className="h-10 animate-pulse bg-slate-800 rounded" />
        </div>
        <div className="rounded-3xl border border-slate-800 bg-slate-900/40 py-12 text-center">
          <p className="text-slate-400">載入中...</p>
        </div>
      </div>
    }>
      <FilterAndListings {...props} />
    </Suspense>
  );
}
