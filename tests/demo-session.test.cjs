const assert = require('node:assert/strict');
const test = require('node:test');
const { loadRoute } = require('./load-route.cjs');

const {
  createDemoSession, saveDemoPosition, removeDemoPosition, setDemoWatched, restoreDemoSession,
} = loadRoute('lib/demo-session.ts', { '@/lib/tickers': loadRoute('lib/tickers.ts') });
const { valuePosition } = loadRoute('lib/portfolio-valuation.ts');

test('demo holdings and watchlist start fresh and reset independently of previous edits', () => {
  const session = createDemoSession();
  assert.equal(session.positions.length, 6);
  assert.ok(session.watchlist.includes('SPY'));
  const changed = setDemoWatched(removeDemoPosition(session, 'AAPL'), 'SPY', false);
  assert.ok(!changed.watchlist.includes('SPY'));
  assert.ok(!changed.positions.some(({ ticker }) => ticker === 'AAPL'));
  assert.deepEqual(createDemoSession(), session);
});

test('demo positions support add, edit, remove and the shared valuation', () => {
  const session = createDemoSession();
  const added = saveDemoPosition(session, { ticker: 'TSLA', shares: 4, avg_buy_price: 100 });
  const edited = saveDemoPosition(added, { ticker: 'TSLA', shares: 5, avg_buy_price: 120 });
  assert.equal(edited.positions.filter(({ ticker }) => ticker === 'TSLA').length, 1);
  const position = edited.positions[0];
  assert.equal(valuePosition(position).currentValue, undefined);
  assert.equal(valuePosition(position, 130).currentValue, 650);
  assert.equal(valuePosition(position, 130).gainLoss, 50);
  assert.equal(valuePosition(position, 100).gainLoss, -100);
  assert.equal(valuePosition(position, 120).gainLossPercent, 0);
  assert.deepEqual(removeDemoPosition(edited, 'TSLA'), session);
});

test('watchlist updates deduplicate and accept only supported stock and ETF symbols', () => {
  const session = createDemoSession();
  const first = setDemoWatched(session, 'TSLA', true);
  const second = setDemoWatched(first, 'TSLA', true);
  assert.deepEqual(first, second);
  assert.deepEqual(setDemoWatched(second, 'BTC/USD', true), second);
  assert.deepEqual(setDemoWatched(second, 'TSLA', false), session);
});

test('restoration validates data and keeps only fictional position and watchlist fields', () => {
  const session = createDemoSession();
  assert.deepEqual(restoreDemoSession(JSON.stringify(session)), session);
  assert.equal(restoreDemoSession('{broken'), null);
  assert.equal(restoreDemoSession(null), null);
  const restored = restoreDemoSession(JSON.stringify({
    positions: [
      { ticker: 'AAPL', shares: 2, avg_buy_price: 50, user_id: 'private-user' },
      { ticker: 'MSFT', shares: -4, avg_buy_price: 60 },
      null,
    ],
    watchlist: ['NVDA', 'NVDA', 'UNKNOWN', null],
    access_token: 'private-token',
  }));
  assert.deepEqual(JSON.parse(JSON.stringify(restored)), {
    positions: [{ ticker: 'AAPL', shares: 2, avg_buy_price: 50 }],
    watchlist: ['NVDA'],
  });
});
