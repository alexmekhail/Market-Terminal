import { POPULAR_TICKERS } from '@/lib/tickers';

export type DemoPosition = { ticker: string; shares: number; avg_buy_price: number };
export type DemoSession = { positions: DemoPosition[]; watchlist: string[] };

export const DEMO_SESSION_KEY = 'market-terminal.demo.v1';
const supported = new Set(POPULAR_TICKERS.map(({ symbol }) => symbol));

export function isDemoSymbol(ticker: string) {
  return supported.has(ticker);
}

export function createDemoSession(): DemoSession {
  return {
    positions: [
      { ticker: 'AAPL', shares: 14, avg_buy_price: 186.50 },
      { ticker: 'MSFT', shares: 8, avg_buy_price: 412.25 },
      { ticker: 'NVDA', shares: 24, avg_buy_price: 121.80 },
      { ticker: 'AMZN', shares: 11, avg_buy_price: 192.45 },
      { ticker: 'GOOGL', shares: 7.5, avg_buy_price: 167.30 },
      { ticker: 'SPY', shares: 5, avg_buy_price: 529.60 },
    ],
    watchlist: ['AAPL', 'NVDA', 'SPY', 'QQQ', 'JPM'],
  };
}

function isDemoPosition(value: unknown): value is DemoPosition {
  if (!value || typeof value !== 'object') return false;
  const { ticker, shares, avg_buy_price } = value as Partial<DemoPosition>;
  return typeof ticker === 'string' && isDemoSymbol(ticker)
    && typeof shares === 'number' && Number.isFinite(shares) && shares > 0 && shares <= 1_000_000
    && typeof avg_buy_price === 'number' && Number.isFinite(avg_buy_price)
    && avg_buy_price > 0 && avg_buy_price <= 1_000_000;
}

export function saveDemoPosition(session: DemoSession, position: DemoPosition): DemoSession {
  if (!isDemoPosition(position)) return session;
  const { ticker, shares, avg_buy_price } = position;
  const next = { ticker, shares, avg_buy_price };
  const exists = session.positions.some((item) => item.ticker === ticker);
  return {
    ...session,
    positions: exists
      ? session.positions.map((item) => item.ticker === ticker ? next : item)
      : [next, ...session.positions],
  };
}

export function removeDemoPosition(session: DemoSession, ticker: string): DemoSession {
  return { ...session, positions: session.positions.filter((item) => item.ticker !== ticker) };
}

export function setDemoWatched(session: DemoSession, ticker: string, watched: boolean): DemoSession {
  if (!isDemoSymbol(ticker)) return session;
  return {
    ...session,
    watchlist: watched
      ? [...new Set([ticker, ...session.watchlist])]
      : session.watchlist.filter((symbol) => symbol !== ticker),
  };
}

export function restoreDemoSession(raw: string | null): DemoSession | null {
  if (raw === null) return null;
  try {
    const value = JSON.parse(raw);
    if (!Array.isArray(value?.positions) || !Array.isArray(value?.watchlist)) return null;
    let session: DemoSession = { positions: [], watchlist: [] };
    for (const position of [...value.positions].reverse()) {
      session = saveDemoPosition(session, position);
    }
    for (const ticker of [...value.watchlist].reverse()) {
      session = setDemoWatched(session, ticker, true);
    }
    return session;
  } catch {
    return null;
  }
}
