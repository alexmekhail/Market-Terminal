'use client';

import { useMarketPolling } from '@/lib/use-market-polling';
import { QuoteStatus } from '@/components/QuoteStatus';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useDemo } from '@/components/DemoProvider';
import { setDemoWatched } from '@/lib/demo-session';
import { useAuth } from '@/components/AuthProvider';
import { StockDetailPanel } from '@/components/StockDetailPanel';
import type { WatchlistItem } from '@/types';
import { formatPrice, formatChangePercent, isPositiveChange } from '@/lib/utils';
import { Skeleton } from '@/components/Skeleton';

export default function WatchlistPage() {
  const { user } = useAuth();
  const { session } = useDemo();
  return <WatchlistPageContent key={session ? 'demo' : user?.id ?? 'anonymous'} userId={user?.id} />;
}

function WatchlistPageContent({ userId }: { userId?: string }) {
  const demo = useDemo();
  const [savedItems, setItems] = useState<WatchlistItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selection, setSelected] = useState<string | null>(null);

  useEffect(() => {
    setItems([]);
    setLoading(Boolean(userId));
    if (!userId) return;
    const controller = new AbortController();
    const { signal } = controller;

    async function load() {
      try {
        const response = await fetch('/api/watchlist', { signal });
        if (!response.ok) return;
        const data = await response.json();
        const list: WatchlistItem[] = data.watchlist ?? [];
        if (signal.aborted) return;
        setItems(list);
        setSelected(list[0]?.ticker ?? null);
      } catch (error) {
        if (!signal.aborted) console.error(error);
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }

    void load();
    return () => controller.abort();
  }, [userId]);

  const items = demo.session?.watchlist.map((ticker) => ({ id: ticker, ticker })) ?? savedItems;
  const selected = items.some((item) => item.ticker === selection) ? selection : items[0]?.ticker;
  const polling = useMarketPolling(items.map((item) => item.ticker));
  const { quotes: prices } = polling;

  async function removeFromWatchlist(ticker: string) {
    if (demo.session) {
      demo.update((session) => setDemoWatched(session, ticker, false));
      return;
    }
    const response = await fetch(`/api/watchlist?ticker=${encodeURIComponent(ticker)}`, { method: 'DELETE' });
    if (!response.ok) return;
    setItems((previous) => previous.filter((item) => item.ticker !== ticker));
    if (selected === ticker) setSelected(items.find((item) => item.ticker !== ticker)?.ticker ?? null);
  }

  if (!userId && !demo.session) {
    return (
      <div className="max-w-screen-xl mx-auto px-4 py-20 text-center">
        <p className="text-text-muted font-mono text-sm">Sign in to view your watchlist.</p>
      </div>
    );
  }

  if (loading && !demo.session) {
    return (
      <div className="max-w-screen-xl mx-auto px-4 py-6">
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <div className="space-y-2">
            {[1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-16 w-full" />)}
          </div>
          <div className="xl:col-span-2">
            <Skeleton className="h-96 w-full" />
          </div>
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="max-w-screen-xl mx-auto px-4 py-20 text-center">
        <p className="text-text-muted font-mono text-sm">
          Your watchlist is empty.{' '}
          <Link href="/search" className="text-accent hover:underline">
            Search for a stock
          </Link>{' '}
          to add it.
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-screen-xl mx-auto px-4 py-6">
      <div className="mb-2"><QuoteStatus state={polling} /></div>
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Watchlist sidebar */}
        <div className="xl:col-span-1">
          <div className="border border-border rounded overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-border bg-bg-tertiary">
              <span className="text-xs font-mono font-semibold text-text-secondary uppercase tracking-wider">
                {demo.session ? 'Demo watchlist' : 'Watchlist'} ({items.length})
              </span>
              {demo.session && <Link href="/search" className="text-xs font-mono text-accent hover:underline">Find stocks</Link>}
            </div>
            <div className="overflow-y-auto max-h-[600px]">
              {items.map((item) => {
                const p = prices[item.ticker];
                const positive = p ? isPositiveChange(p.change) : true;
                const isSelected = selected === item.ticker;
                return (
                  <div
                    key={item.id}
                    className={`flex items-center justify-between px-4 py-3 border-b border-border last:border-b-0 transition-colors group ${
                      isSelected ? 'bg-bg-hover border-l-2 border-l-accent' : 'hover:bg-bg-hover'
                    }`}
                  >
                    <button
                      onClick={() => setSelected(item.ticker)}
                      aria-pressed={isSelected}
                      className="flex-1 flex items-center justify-between gap-3 text-left"
                    >
                      <div>
                        <div className="font-mono font-semibold text-sm text-text-primary tracking-wider">
                          {item.ticker}
                        </div>
                      </div>
                      {p ? (
                        <div className="text-right">
                          <div className="font-mono text-sm text-text-primary">{formatPrice(p.price)}</div>
                          <div className={`font-mono text-xs ${positive ? 'text-gain' : 'text-loss'}`}>
                            {formatChangePercent(p.changePercent)}
                          </div>
                        </div>
                      ) : (
                        polling.loading ? <Skeleton className="h-8 w-16" /> : <span className="text-xs text-text-muted">Unavailable</span>
                      )}
                    </button>
                    <button
                      onClick={() => removeFromWatchlist(item.ticker)}
                      className="ml-2 text-text-muted hover:text-loss transition-all text-lg leading-none flex-shrink-0"
                      aria-label={`Remove ${item.ticker} from watchlist`}
                    >
                      ×
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Detail panel */}
        <div className="xl:col-span-2">
          {selected ? (
            <StockDetailPanel ticker={selected} />
          ) : (
            <div className="border border-border rounded flex items-center justify-center h-64">
              <p className="text-text-muted font-mono text-sm">Select a stock to view details</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
