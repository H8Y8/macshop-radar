import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'UI Component Library - MacShop Radar',
  description: 'Showcase of Uiverse.io integrated components',
};

export default function UIverseDemoPage() {
  return (
    <main className="min-h-screen bg-slate-950 py-12">
      <div className="mx-auto max-w-6xl px-4">
        {/* Header */}
        <header className="mb-12 text-center">
          <h1 className="text-4xl font-bold text-white mb-3">
            UI Component Library
          </h1>
          <p className="text-slate-400 text-lg">
            Uiverse.io integrated components for MacShop Radar
          </p>
          <p className="text-sm text-slate-500 mt-2">
            Built with Tailwind CSS · Open Source · MIT License
          </p>
        </header>

        {/* Import client component */}
        <UIverseDemoClient />
      </div>
    </main>
  );
}

// Import the client component for interactive demos
import { UIverseDemoClient } from './UIverseDemoClient';
