'use client';

import { useMarketPolling } from '@/lib/use-market-polling';
import { QuoteStatus } from '@/components/QuoteStatus';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useDemo } from './DemoProvider';
import { removeDemoPosition, saveDemoPosition, type DemoPosition } from '@/lib/demo-session';
import { useAuth } from './AuthProvider';
import { AddPositionModal } from './AddPositionModal';
import type { PortfolioPosition } from '@/types';
import { valuePosition } from '@/lib/portfolio-valuation';
import { formatPrice, isPositiveChange } from '@/lib/utils';
import { Skeleton } from './Skeleton';

export function PortfolioTable() {
  const { user } = useAuth();
  const { session } = useDemo();
  return <PortfolioTableContent key={session ? 'demo' : user?.id ?? 'anonymous'} userId={user?.id} />;
}

function PortfolioTableContent({ userId }: { userId?: string }) {
  const demo = useDemo();
  const [savedPositions, setPositions] = useState<PortfolioPosition[]>([]);
  const [loading, setLoading] = useState(true);
  const [positionForm, setPositionForm] = useState<DemoPosition | 'add' | null>(null);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    setPositions([]);
    setLoading(Boolean(userId));
    if (!userId) return;
    const controller = new AbortController();
    const { signal } = controller;

    async function load() {
      try {
        const response = await fetch('/api/portfolio', { signal });
        if (!response.ok) return;
        const data = await response.json();
        const list: PortfolioPosition[] = data.positions ?? [];
        if (signal.aborted) return;
        setPositions(list);
      } catch (error) {
        if (!signal.aborted) console.error(error);
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }

    void load();
    return () => controller.abort();
  }, [userId, refresh]);

  const positions = demo.session?.positions.map((position) => ({ ...position, id: position.ticker })) ?? savedPositions;
  const polling = useMarketPolling(positions.map((item) => item.ticker));
  const { quotes: prices } = polling;

  async function deletePosition(id: string) {
    if (demo.session) {
      demo.update((session) => removeDemoPosition(session, id));
      return;
    }
    const response = await fetch(`/api/portfolio?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (response.ok) setPositions((previous) => previous.filter((position) => position.id !== id));
  }

  const enriched = positions.map((position) => valuePosition(position, prices[position.ticker]?.price));

  const totalValue = enriched.reduce((sum, p) => sum + (p.currentValue ?? 0), 0);
  const totalGainLoss = enriched.reduce((sum, p) => sum + (p.gainLoss ?? 0), 0);

  const hasMissingPrices = enriched.some((position) => position.currentValue === undefined);

  if (!userId && !demo.session) {
    return (
      <div className="border border-border rounded p-4 text-center">
        <p className="text-text-muted text-xs font-mono">Sign in to track your portfolio</p>
      </div>
    );
  }

  return (
    <>
      <div className="border border-border rounded overflow-hidden">
        <div className="px-4 py-2.5 border-b border-border bg-bg-tertiary flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-mono font-semibold text-text-secondary uppercase tracking-wider">{demo.session ? 'Demo portfolio' : 'Portfolio'}</span>
          {positions.length > 0 && <QuoteStatus state={polling} />}
          <div className="flex items-center gap-4">
            {totalValue > 0 && (
              <div className="flex items-center gap-3 font-mono text-xs">
                <span className="text-text-muted">{hasMissingPrices ? 'Quoted subtotal' : 'Total'}</span>
                <span className="text-text-primary font-semibold">{formatPrice(totalValue)}</span>
                <span className={isPositiveChange(totalGainLoss) ? 'text-gain' : 'text-loss'}>
                  {isPositiveChange(totalGainLoss) ? '+' : ''}{formatPrice(totalGainLoss)}
                </span>
              </div>
            )}
            <button
              onClick={() => setPositionForm('add')}
              className="text-xs font-mono border border-accent text-accent px-2 py-0.5 rounded hover:bg-accent hover:text-white transition-colors"
            >
              + Add
            </button>
          </div>
        </div>

        {!demo.session && loading && (
          <div className="p-2 space-y-1">
            {[1, 2, 3].map((i) => <Skeleton key={i} className="h-12 w-full" />)}
          </div>
        )}

        {(demo.session || !loading) && enriched.length === 0 && (
          <div className="p-6 text-text-muted text-xs font-mono text-center">
            No positions yet. Click &quot;+ Add&quot; to add your first holding.
          </div>
        )}

        {(demo.session || !loading) && enriched.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs font-mono">
              <thead>
                <tr className="border-b border-border text-text-muted">
                  <th className="text-left px-4 py-2 font-medium uppercase tracking-wider">Ticker</th>
                  <th className="text-right px-4 py-2 font-medium uppercase tracking-wider">Shares</th>
                  <th className="text-right px-4 py-2 font-medium uppercase tracking-wider">Avg Cost</th>
                  <th className="text-right px-4 py-2 font-medium uppercase tracking-wider">Price</th>
                  <th className="text-right px-4 py-2 font-medium uppercase tracking-wider">Value</th>
                  <th className="text-right px-4 py-2 font-medium uppercase tracking-wider">P&L</th>
                  <th className="text-right px-4 py-2 font-medium uppercase tracking-wider">P&L %</th>
                  <th scope="col" className="px-2 py-2"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {enriched.map((pos) => {
                  const gl = pos.gainLoss ?? 0;
                  const glPct = pos.gainLossPercent ?? 0;
                  const positive = isPositiveChange(gl);
                  return (
                    <tr key={pos.id} className="border-b border-border last:border-b-0 hover:bg-bg-hover group">
                      <td className="px-4 py-3 text-text-primary font-semibold tracking-wider">{demo.session ? <Link className="hover:text-accent hover:underline" href={`/stock/${pos.ticker}`}>{pos.ticker}</Link> : pos.ticker}</td>
                      <td className="px-4 py-3 text-right text-text-secondary">{pos.shares}</td>
                      <td className="px-4 py-3 text-right text-text-secondary">{formatPrice(pos.avg_buy_price)}</td>
                      <td className="px-4 py-3 text-right text-text-primary">
                        {pos.currentPrice !== undefined ? formatPrice(pos.currentPrice) : polling.loading ? <Skeleton className="h-3 w-16 ml-auto" /> : '–'}
                      </td>
                      <td className="px-4 py-3 text-right text-text-primary">
                        {pos.currentValue !== undefined ? formatPrice(pos.currentValue) : '–'}
                      </td>
                      <td className={`px-4 py-3 text-right ${positive ? 'text-gain' : 'text-loss'}`}>
                        {pos.gainLoss !== undefined ? `${positive ? '+' : ''}${formatPrice(gl)}` : '–'}
                      </td>
                      <td className={`px-4 py-3 text-right ${positive ? 'text-gain' : 'text-loss'}`}>
                        {pos.gainLossPercent !== undefined ? `${positive ? '+' : ''}${glPct.toFixed(2)}%` : '–'}
                      </td>
                      <td className="px-2 py-3 text-right">
                        {demo.session && (
                          <button type="button" className="mr-2 text-accent hover:underline" aria-label={`Edit ${pos.ticker} position`} onClick={() => setPositionForm(pos)}>Edit</button>
                        )}
                        <button
                          onClick={() => deletePosition(pos.id)}
                          className="text-text-muted hover:text-loss transition-all text-base leading-none"
                          aria-label={`Remove ${pos.ticker} position`}
                        >
                          ×
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {positionForm && (
        <AddPositionModal
          onClose={() => setPositionForm(null)}
          editTicker={positionForm === 'add' ? undefined : positionForm.ticker}
          editShares={positionForm === 'add' ? undefined : positionForm.shares}
          editAvgPrice={positionForm === 'add' ? undefined : positionForm.avg_buy_price}
          onDemoSave={demo.session ? (position) => demo.update((session) => saveDemoPosition(session, position)) : undefined}
          onSuccess={() => setRefresh((value) => value + 1)}
        />
      )}
    </>
  );
}
