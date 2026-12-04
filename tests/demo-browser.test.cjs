const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { mkdirSync, readdirSync, readFileSync } = require('node:fs');
const { createServer } = require('node:net');
const { spawn, spawnSync } = require('node:child_process');
const { once } = require('node:events');
const { setTimeout: delay } = require('node:timers/promises');
const test = require('node:test');
const storageKey = 'market-terminal.demo.v1';

const next = require.resolve('next/dist/bin/next');
const authOrigin = 'https://supabase-demo.invalid';
const env = {
  ...process.env,
  NEXT_PUBLIC_SUPABASE_URL: authOrigin,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'synthetic-public-demo-validation',
  ALPACA_API_KEY: 'synthetic-alpaca-key-demo-validation',
  ALPACA_API_SECRET: 'synthetic-alpaca-secret-demo-validation',
  ANTHROPIC_API_KEY: 'synthetic-anthropic-key-demo-validation',
  SUPABASE_SERVICE_ROLE_KEY: 'synthetic-service-role-demo-validation',
};

test('demo browser flow and account isolation', {
  skip: process.env.RUN_BROWSER_TESTS !== '1',
  timeout: 120_000,
}, async (t) => {
  const build = spawnSync(process.execPath, [next, 'build'], { env, stdio: 'inherit' });
  assert.equal(build.status, 0, build.error?.message ?? 'Production build failed');
  const privateMarkers = [env.ALPACA_API_KEY, env.ALPACA_API_SECRET, env.ANTHROPIC_API_KEY, env.SUPABASE_SERVICE_ROLE_KEY];
  for (const asset of readdirSync('.next/static', { recursive: true }).filter((entry) => entry.endsWith('.js'))) {
    const source = readFileSync('.next/static/' + asset, 'utf8');
    assert.ok(privateMarkers.every((marker) => !source.includes(marker)), 'Private credential embedded in ' + asset);
  }

  const probe = createServer();
  probe.listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const { port } = probe.address();
  probe.close();
  await once(probe, 'close');
  const base = 'http://127.0.0.1:' + port;
  const server = spawn(process.execPath, [next, 'start', '--hostname', '127.0.0.1', '--port', String(port)], {
    env: { ...env, ALPACA_API_KEY: '', ALPACA_API_SECRET: '' },
    stdio: 'inherit',
  });
  t.after(async () => {
    if (server.exitCode !== null || server.signalCode !== null) return;
    const exited = once(server, 'exit');
    server.kill();
    await exited;
  });
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(base, { signal: AbortSignal.timeout(1_000) }).catch(() => null);
    if (response?.ok) break;
    assert.ok(attempt < 20 && server.exitCode === null, 'Local server failed to start');
    await delay(250);
  }

  const browser = await chromium.launch({
    channel: process.env.MARKET_TERMINAL_BROWSER_CHANNEL || undefined,
  });
  try {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 980 } });
    ctx.setDefaultTimeout(12_000);
    const page = await ctx.newPage();
    const captures = process.env.SCREENSHOT_DIR;
    if (captures) mkdirSync(captures, { recursive: true });
    const savePage = async (name, fullPage = false) => {
      if (captures) await page.screenshot({ path: captures + '/' + name + '.png', fullPage });
    };
    const saveElement = async (locator, name) => {
      if (captures) await locator.screenshot({ path: captures + '/' + name + '.png' });
    };
    const privateCalls = [];
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => {
      if (/\/api\/(portfolio|watchlist|insights)(\?|$)/.test(request.url())) {
        privateCalls.push(request.method() + ' ' + request.url());
      }
    });

    let quoteRequests = 0;
    let priceChange = 0;
    let omitUnquotedSymbol = false;
    let failSnapshots = false;
    await ctx.route(/\/api\/(crypto\/)?snapshots\?/, route => {
      const symbols = new URL(route.request().url()).searchParams.get('symbols').split(',');
      assert.equal(new Set(symbols).size, symbols.length);
      quoteRequests++;
      if (failSnapshots) return route.fulfill({ status: 429, headers: { 'Retry-After': '10' }, json: { error: 'Rate limited' } });
      const now = Date.now();
      const quotes = Object.fromEntries(symbols.filter(symbol => !omitUnquotedSymbol || symbol !== 'NOC').map(symbol => {
        const n = [...symbol].reduce((sum, char) => sum + char.charCodeAt(0), 0);
        const samplePrices = { AAPL: 190, MSFT: 434, NVDA: 138, AMZN: 201, GOOGL: 172, SPY: 558, QQQ: 496, JPM: 213 };
        const price = (samplePrices[symbol] ?? 90 + n % 220) + priceChange;
        const change = n % 5 - 2;
        const prevClose = price - change;
        return [symbol, { ticker: symbol, price, marketTime: now - 45000, fetchedAt: now,
          open: price - 0.5, high: price + 4, low: price - 4, volume: 27400000,
          prevClose, change, changePercent: (change / prevClose) * 100 }];
      }));
      return route.fulfill({ json: quotes });
    });
    await ctx.route(/\/api\/(stock\/[^/]+\/)?news(\?|$)/, route => route.fulfill({ json: { news: [] } }));
    await ctx.route(/\/api\/stock\/[^/]+\/bars\?/, route => route.fulfill({
      json: { chartData: Array.from({ length: 42 }, (_, i) => ({
        time: 1796308200 + i * 300, value: 187 + i * 0.08 + Math.sin(i * 0.8) * 1.1,
      })) },
    }));

    await page.clock.install();
    await page.goto(base);
    const entry = page.getByRole('link', { name: 'Explore Demo' });
    await entry.waitFor();
    await page.getByText('Current snapshot', { exact: false }).first().waitFor();
    await savePage('dashboard');
    const heatmap = page.getByText('Market Heatmap', { exact: true });
    const heatmapSection = heatmap.locator('../..');
    await saveElement(heatmapSection, 'heatmap');

    console.log('Checking entry');
    await entry.focus();
    await page.keyboard.press('Enter');
    const portfolio = page.locator('#portfolio');
    await portfolio.getByText('Demo portfolio', { exact: true }).waitFor();
    await portfolio.getByRole('row').filter({ hasText: 'AAPL' }).getByText('$2,660.00').waitFor();
    await saveElement(portfolio.locator('table').locator('../../..'), 'demo-portfolio');
    console.log('Checking portfolio CRUD');
    const row = (ticker) => portfolio.getByRole('row').filter({ hasText: ticker });
    await page.getByRole('button', { name: 'Edit AAPL position' }).click();
    assert.equal(await page.getByRole('dialog').count(), 1);
    await page.keyboard.press('Escape');
    await page.getByRole('dialog').waitFor({ state: 'detached' });
    await page.getByRole('button', { name: 'Edit AAPL position' }).click();
    await page.getByLabel('Shares', { exact: true }).fill('4');
    await page.getByLabel('Avg Buy Price ($)', { exact: true }).fill('100');
    await page.getByRole('button', { name: 'Update Position' }).click();
    await row('AAPL').getByText('$760.00').waitFor();
    await row('AAPL').getByText('+$360.00').waitFor();
    omitUnquotedSymbol = true;
    await page.getByRole('button', { name: '+ Add' }).click();
    const symbol = page.getByLabel('Ticker / Company');
    await symbol.fill('NOC');
    await page.getByRole('button', { name: /NOC Northrop/ }).waitFor();
    await symbol.press('ArrowDown');
    await symbol.press('Enter');
    await page.getByLabel('Shares', { exact: true }).fill('2');
    await page.getByLabel('Avg Buy Price ($)', { exact: true }).fill('120');
    await page.getByRole('button', { name: 'Add Position', exact: true }).click();
    await row('NOC').waitFor();
    await portfolio.getByText('Quoted subtotal').waitFor();

    console.log('Checking reload');
    await page.reload();
    await row('AAPL').getByText('$760.00').waitFor();
    await page.getByRole('button', { name: 'Remove NOC position' }).click();
    await row('NOC').waitFor({ state: 'detached' });

    console.log('Checking polling');
    priceChange = 12;
    await page.clock.fastForward(31_000);
    await row('AAPL').getByText('$808.00').waitFor();
    failSnapshots = true;
    await page.clock.fastForward(31_000);
    await portfolio.getByText(/Rate limited/).waitFor();
    await row('AAPL').getByText('$808.00').waitFor();
    await saveElement(portfolio.getByText(/Rate limited/), 'quote-freshness');
    failSnapshots = false;
    await page.clock.setSystemTime(Date.now());
    await page.reload();
    await row('AAPL').getByText('$808.00').waitFor();

    console.log('Checking watchlist');
    await page.getByRole('link', { name: 'Watchlist', exact: true }).click();
    await page.getByText('Demo watchlist (5)').waitFor();
    await page.getByText(/Sample analysis/).waitFor();
    await page.locator('canvas').first().waitFor();
    await savePage('demo-watchlist');
    await page.getByRole('link', { name: 'Find stocks' }).click();
    await page.getByPlaceholder('Search ticker or company name…').fill('AMD');
    await page.getByRole('button', { name: /AMD/ }).first().click();
    await page.getByRole('button', { name: '☆ Watch' }).click();
    await page.getByRole('button', { name: '★ Watching' }).waitFor();
    await page.getByRole('link', { name: 'Watchlist', exact: true }).click();
    await page.getByText('Demo watchlist (6)').waitFor();
    await page.getByRole('button', { name: 'Remove AMD from watchlist' }).click();
    await page.getByText('Demo watchlist (5)').waitFor();

    console.log('Checking independent session');
    const independent = await ctx.newPage();
    await independent.goto(base);
    await independent.getByRole('link', { name: 'Explore Demo' }).waitFor();
    assert.equal(await independent.evaluate(key => sessionStorage.getItem(key), storageKey), null);
    await independent.close();
    await page.getByRole('button', { name: 'Reset demo' }).click();
    await page.getByRole('link', { name: 'Demo portfolio', exact: true }).click();
    assert.equal(await row('AAPL').getByRole('cell').nth(1).textContent(), '14');

    await row('AAPL').getByRole('link').click();
    await page.locator('canvas').first().waitFor();
    await page.getByText(/Sample analysis/).waitFor();
    await savePage('stock-detail', true);
    await saveElement(page.getByText('AI Insights', { exact: true }).locator('../..'), 'sample-analysis');

    console.log('Checking mobile');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('link', { name: 'Watchlist', exact: true }).click();
    await page.getByText('Demo watchlist (5)').waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await savePage('mobile-watchlist', true);
    await page.getByRole('link', { name: 'Exit demo' }).click();
    await entry.waitFor();
    await page.waitForFunction(key => sessionStorage.getItem(key) === null, storageKey);
    assert.deepEqual(privateCalls, [], 'demo actions made a protected API request');
    assert.deepEqual(errors, []);
    assert.ok(quoteRequests > 2);
    for (const path of ['portfolio', 'watchlist', 'insights']) {
      const methods = path === 'insights' ? ['POST'] : ['GET', 'POST', 'DELETE'];
      for (const method of methods) {
        const response = await ctx.request.fetch(base + '/api/' + path, { method });
        assert.equal(response.status(), 401, method + ' /api/' + path);
      }
    }
    console.log('Checking sign-in');
    const identity = { id: '00000000-0000-0000-0000-000000000009', email: 'test@example.invalid',
      aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() };
    const expiry = Math.floor(Date.now() / 1000) + 3600;
    const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
    const jwt = encode({ typ: 'JWT', alg: 'HS256' }) + '.' + encode({ sub: identity.id, exp: expiry }) + '.synthetic';
    await ctx.route(authOrigin + '/auth/v1/**', route => {
      const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,OPTIONS' };
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
      if (route.request().url().includes('/logout')) return route.fulfill({ status: 204, headers });
      return route.fulfill({ headers, json: { access_token: jwt, refresh_token: 'test-refresh', expires_at: expiry,
        expires_in: 3600, token_type: 'bearer', user: identity } });
    });
    const accountPositions = [{ id: 'account-position', ticker: 'IBM', shares: 9, avg_buy_price: 250,
      user_id: identity.id, created_at: new Date().toISOString() }];
    await ctx.route('**/api/portfolio**', async route => {
      const method = route.request().method();
      if (method === 'POST') {
        accountPositions.push({ ...route.request().postDataJSON(), id: 'account-position-2', user_id: identity.id });
        return route.fulfill({ status: 201, json: { position: accountPositions[1] } });
      }
      return route.fulfill({ json: { positions: accountPositions } });
    });
    await ctx.route('**/api/watchlist**', route => route.fulfill({
      json: { watchlist: [{ id: 'account-watch-item', ticker: 'IBM', user_id: identity.id }] },
    }));
    await ctx.route('**/api/insights', route => route.fulfill({ json: { signal: 'Hold', confidence: 50,
      sentiment: 'Neutral', reasons: ['Synthetic signed-in response'], summary: 'Browser fixture' } }));
    await entry.click();
    await row('AAPL').waitFor();
    await page.getByRole('button', { name: 'Remove AAPL position' }).click();
    await page.getByRole('button', { name: 'Sign In', exact: true }).click();
    await page.locator('input[type=email]').fill(identity.email);
    await page.locator('input[type=password]').fill('synthetic-password');
    await page.getByRole('button', { name: 'Sign In', exact: true }).last().click();
    await page.getByRole('button', { name: 'Sign Out', exact: true }).waitFor();
    await page.waitForFunction(key => sessionStorage.getItem(key) === null, storageKey);
    await row('IBM').waitFor();
    assert.equal(await row('AAPL').count(), 0);
    await page.getByRole('button', { name: '+ Add' }).click();
    await page.getByLabel('Ticker / Company').fill('MSFT');
    await page.getByLabel('Shares', { exact: true }).fill('3');
    await page.getByLabel('Avg Buy Price ($)', { exact: true }).fill('104');
    await page.getByRole('button', { name: 'Add Position', exact: true }).click();
    await row('MSFT').waitFor();
    await page.getByRole('link', { name: 'Watchlist', exact: true }).click();
    await page.getByText('Watchlist (1)', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Sign Out', exact: true }).click();
    await entry.waitFor();
    await entry.click();
    await row('AAPL').waitFor();
    assert.equal(await row('IBM').count(), 0);
    console.log('Passed demo → mocked Supabase sign-in → personal portfolio read/write and watchlist read → sign-out → fresh demo.');
    console.log('Passed desktop/mobile demo, portfolio CRUD and P&L, watchlist search/add/remove, reload/tab isolation, quote refresh/outage, reset/exit, zero private demo calls, and anonymous 401 checks.');
  } finally {
    await browser.close();
  }
});
