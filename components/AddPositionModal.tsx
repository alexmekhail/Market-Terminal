'use client';

import { useState, useRef, useEffect, useId } from 'react';
import { searchTickers } from '@/lib/tickers';
import { isDemoSymbol, type DemoPosition } from '@/lib/demo-session';
import type { TickerInfo } from '@/lib/tickers';

interface AddPositionModalProps {
  onClose: () => void;
  onSuccess: () => void;
  onDemoSave?: (position: DemoPosition) => void;
  editTicker?: string;
  editShares?: number;
  editAvgPrice?: number;
}

export function AddPositionModal({ onClose, onSuccess, onDemoSave, editTicker, editShares, editAvgPrice }: AddPositionModalProps) {
  const formId = useId();
  const [ticker, setTicker] = useState(editTicker ?? '');
  const [shares, setShares] = useState(editShares?.toString() ?? '');
  const [avgPrice, setAvgPrice] = useState(editAvgPrice?.toString() ?? '');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [highlightIndex, setHighlightIndex] = useState(-1);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const suggestions = onDemoSave
    ? searchTickers(ticker, Infinity).filter(({ symbol }) => isDemoSymbol(symbol)).slice(0, 8)
    : searchTickers(ticker);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  function selectTicker(info: TickerInfo) {
    setTicker(info.symbol);
    setHighlightIndex(-1);
    setShowSuggestions(false);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!showSuggestions || suggestions.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIndex((i) => Math.min(i + 1, suggestions.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIndex((i) => Math.max(i - 1, -1));
    } else if (e.key === 'Enter' && highlightIndex >= 0) {
      e.preventDefault();
      selectTicker(suggestions[highlightIndex]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setShowSuggestions(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const position = { ticker: ticker.trim().toUpperCase(), shares: Number(shares), avg_buy_price: Number(avgPrice) };
    if (onDemoSave) {
      if (!isDemoSymbol(position.ticker) || !Number.isFinite(position.shares)
        || position.shares <= 0 || position.shares > 1_000_000
        || !Number.isFinite(position.avg_buy_price) || position.avg_buy_price <= 0
        || position.avg_buy_price > 1_000_000) {
        setError('Choose a supported stock or ETF and enter positive amounts up to 1,000,000.');
        return;
      }
      onDemoSave(position);
      onClose();
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/portfolio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(position),
      });

      if (!res.ok) {
        const d = await res.json();
        setError(d.error ?? 'Failed to save position');
      } else {
        onSuccess();
        onClose();
      }
    } catch {
      setError('Failed to save position');
    } finally {
      setLoading(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={formId}
      onCancel={onClose}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
      className="w-[calc(100%-2rem)] max-w-sm rounded-lg border border-border bg-bg-secondary p-0 text-text-primary backdrop:bg-black/70"
    >
      <div className="p-6">
        <div className="flex items-center justify-between mb-5">
          <h2 id={formId} className="text-text-primary font-mono font-semibold text-sm uppercase tracking-wider">
            {editTicker ? 'Edit Position' : 'Add Position'}
          </h2>
          <button aria-label="Close position form" onClick={onClose} className="text-text-muted hover:text-text-primary text-xl leading-none">×</button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Ticker with autocomplete */}
          <div className="relative">
            <label htmlFor={formId + "-ticker"} className="block text-text-muted text-xs font-mono uppercase tracking-wider mb-1.5">
              Ticker / Company
            </label>
            <input
              id={formId + "-ticker"}
              type="text"
              value={ticker}
              onChange={(e) => {
                setTicker(e.target.value.toUpperCase());
                setHighlightIndex(-1);
                setShowSuggestions(true);
              }}
              onFocus={() => setShowSuggestions(true)}
              onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
              onKeyDown={handleKeyDown}
              disabled={!!editTicker}
              required
              maxLength={10}
              placeholder="e.g. AAPL or Apple"
              className="w-full bg-bg-tertiary border border-border rounded px-3 py-2 text-text-primary text-sm font-mono focus:outline-none focus:border-accent disabled:opacity-50 uppercase tracking-widest placeholder:normal-case placeholder:tracking-normal"
            />
            {showSuggestions && suggestions.length > 0 && (
              <div
                className="absolute top-full left-0 right-0 mt-1 bg-bg-secondary border border-border rounded shadow-xl z-50 overflow-hidden"
              >
                {suggestions.map((s, i) => (
                  <button
                    key={s.symbol}
                    type="button"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => selectTicker(s)}
                    className={`w-full text-left px-3 py-2 flex items-center justify-between gap-3 transition-colors ${
                      i === highlightIndex ? 'bg-bg-hover' : 'hover:bg-bg-hover'
                    }`}
                  >
                    <span className="font-mono font-semibold text-sm text-text-primary">{s.symbol}</span>
                    <span className="font-sans text-xs text-text-muted truncate">{s.name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            <label htmlFor={formId + "-shares"} className="block text-text-muted text-xs font-mono uppercase tracking-wider mb-1.5">Shares</label>
            <input
              type="number"
              id={formId + "-shares"}
              value={shares}
              onChange={(e) => setShares(e.target.value)}
              required
              min="0.0001"
              step="any"
              placeholder="e.g. 10"
              className="w-full bg-bg-tertiary border border-border rounded px-3 py-2 text-text-primary text-sm font-mono focus:outline-none focus:border-accent placeholder:text-text-muted"
            />
          </div>
          <div>
            <label htmlFor={formId + "-cost"} className="block text-text-muted text-xs font-mono uppercase tracking-wider mb-1.5">Avg Buy Price ($)</label>
            <input
              type="number"
              id={formId + "-cost"}
              value={avgPrice}
              onChange={(e) => setAvgPrice(e.target.value)}
              required
              min="0.0001"
              step="any"
              placeholder="e.g. 150.00"
              className="w-full bg-bg-tertiary border border-border rounded px-3 py-2 text-text-primary text-sm font-mono focus:outline-none focus:border-accent placeholder:text-text-muted"
            />
          </div>

          {error && <p role="alert" className="text-loss text-xs font-mono">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-accent hover:bg-accent/80 disabled:opacity-50 text-white font-mono text-sm py-2 rounded transition-colors"
          >
            {loading ? 'Saving…' : editTicker ? 'Update Position' : 'Add Position'}
          </button>
        </form>
      </div>
    </dialog>
  );
}
