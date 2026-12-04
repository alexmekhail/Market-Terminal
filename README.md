<img src="docs/logo.svg" width="72" alt="Market Terminal logo">

# Market Terminal

[Open the live dashboard](https://market-terminal-dashboard.vercel.app/) · Select **Explore Demo** to try a fictional portfolio, no account needed

Market-Terminal combines equity and cryptocurrency research, portfolio valuation, and watchlist management in a browser-based financial terminal. It uses Next.js to keep provider credentials on the server, share batched quote refreshes across widgets, and scope each account’s saved data through Supabase Auth and PostgreSQL row-level security.

## Interactive demo

1. Open the [live dashboard](https://market-terminal-dashboard.vercel.app/) and explore the market overview and sector heatmap.
2. Select **Explore Demo** in the header to jump to the fictional portfolio.
3. Add, edit, or remove a stock or ETF holding. The portfolio recalculates market value and unrealized gain or loss from available quotes. When only some positions have prices, the header shows a quoted subtotal.
4. Open **Watchlist** to browse its sample entries. Use **Find stocks** or **Search** to look up a stock or ETF, then select **Watch** on its detail page. Select any watchlist row to view its chart, statistics, news, and a labeled static analysis example.
5. Use **Reset demo** to restore both seeded lists. Use **Exit demo** to discard your edits and return to the public dashboard, or **Sign In** to manage your own holdings.

Demo holdings and watchlists are fictional. Quotes come from the same Alpaca snapshot pipeline used throughout the app. Demo edits survive navigation and refresh in the same tab while browser session storage is available. A new independent tab starts with its own session. Browsers may copy initial session storage when duplicating a tab or restore it when reopening a browser session. Copies do not sync. Successful sign-in clears that tab’s demo state.

## Screenshots

These captures show the running app with fictional holdings and controlled market-data responses for repeatable UI verification.

![Market dashboard with stock ticker bar, market overview, sector heatmap, and Explore Demo entry](docs/screenshots/dashboard.png)

| Portfolio | Watchlist |
| --- | --- |
| [Demo holdings, market value, and unrealized P&L](docs/screenshots/demo-portfolio.png) | [Sample watchlist with an equity chart and statistics](docs/screenshots/demo-watchlist.png) |

[Sector heatmap](docs/screenshots/heatmap.png) · [Stock detail](docs/screenshots/stock-detail.png) · [Sample AI analysis](docs/screenshots/sample-analysis.png) · [Quote freshness during rate limiting](docs/screenshots/quote-freshness.png) · [Phone layout](docs/screenshots/mobile-watchlist.png)

## Features

- **Market dashboard.** Scrolling equity ticker, market and sector overview, and an interactive sector heatmap. The heatmap uses a curated stock universe and size weights, with colors based on daily percentage change.
- **Instrument details.** Stock and crypto charts with 1D, 1W, and 1M ranges. Equity details include price and volume statistics, ticker-specific news, and optional Claude analysis for verified accounts.
- **Symbol search.** Find instruments by symbol or name within the bundled universe of stocks, ETFs, and crypto pairs.
- **Watchlist and portfolio.** Sign in with email and password to add or remove watchlist symbols and record or remove positions. Recording a position for a symbol already held updates its quantity and cost basis. The portfolio computes unrealized profit and loss from tracked prices and user-entered cost basis.
- **Market data.** Alpaca REST provides equity and crypto snapshots and historical bars. Quote widgets refresh automatically while the tab is visible.

## Tech stack

| Technology | Responsibility |
| --- | --- |
| Next.js 15, React 19, TypeScript | App Router pages, route handlers, typed data models, and client state |
| Tailwind CSS and Lightweight Charts | Dashboard layout and historical price charts |
| Alpaca Market Data | REST snapshots, historical bars, and news |
| Supabase Auth and PostgreSQL | Email/password sessions and per-user watchlist and portfolio storage |
| Anthropic Claude | Optional structured stock analysis |
| Vercel and GitHub Actions | Hosting and a workflow that type-checks and tests pull requests and builds and deploys pushes to main |

## Architecture

```mermaid
flowchart LR
    CI["GitHub Actions"] -->|Type-check, test and deploy main| Vercel
    subgraph Browser
      UI["React dashboard"]
      Poll["Shared quote polling"]
      Demo["Session storage · fictional positions and watchlist"]
      Sample["Static sample analysis"]
      UI --> Poll
      UI -->|Demo edits| Demo
      UI -->|Demo analysis| Sample
    end
    subgraph Vercel["Vercel · Next.js"]
      Market["Public market routes"]
      Private["Protected portfolio and watchlist routes"]
      Insights["Protected insights route"]
    end
    Poll -->|Batched snapshots| Market
    UI -->|Historical bars and news| Market
    UI -->|Personal data and session cookies| Private
    UI -->|Live analysis and session cookies| Insights
    UI -->|Email and password| Auth["Supabase Auth"]
    Private -->|Verify user| Auth
    Insights -->|Verify user| Auth
    Private -->|User-scoped queries| DB["Supabase PostgreSQL · RLS"]
    Market -->|Server-side credentials| Alpaca["Alpaca REST"]
    Insights -->|Server-side credentials| Claude["Anthropic Claude"]
```

Pages and route handlers live in [`app/`](app/). [`lib/alpaca.ts`](lib/alpaca.ts) fetches REST data and normalizes snapshots for the UI. [`middleware.ts`](middleware.ts) refreshes Supabase sessions, and the private route handlers verify the user before querying tables protected by [row-level security](supabase-schema.sql).

## Getting started

Use Node.js 20.19 or later in the 20.x line with npm to match the repository's CI configuration. A Supabase project and Alpaca Market Data credentials are required for the full REST and account flows.

```bash
git clone https://github.com/alexmekhail/Market-Terminal.git
cd Market-Terminal
npm ci
cp .env.local.example .env.local
```

Configure `.env.local` using the checked-in [template](.env.local.example).

| Variable | Scope and purpose |
| --- | --- |
| `ALPACA_API_KEY`, `ALPACA_API_SECRET` | Server only. Required for Alpaca REST requests. |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public Supabase project URL and anon key. Required for authentication and saved data. |
| `ANTHROPIC_API_KEY` | Optional and server only. Enables Claude analysis. The insights route returns fallback content if omitted. |

1. Enable the email/password provider in Supabase. Run [`supabase-schema.sql`](supabase-schema.sql) once in the SQL Editor of your development project to create the tables and policies. If email confirmation is enabled, configure the Supabase Site URL and confirm the account before signing in.
2. The demo needs no additional configuration. Add Alpaca credentials if you want prices, bars, and news locally. Configure Supabase only if you want to exercise signed-in flows. Run `npm run dev` and open [localhost:3000](http://localhost:3000).
3. To preview a production build, run `npm run build` followed by `npm start`. The current build fetches Inter and JetBrains Mono from Google Fonts. Set any needed `NEXT_PUBLIC_*` values before building because Next.js embeds them in the browser bundle.

## Engineering highlights

### Authentication, credentials, and demo isolation

Preview deployments can build without Supabase configuration. Configure the public Supabase settings for the preview environment to enable account features.

- REST credentials and the Anthropic key belong in server-only environment variables. Store local values in the ignored `.env.local` file and configure hosted values through your deployment environment.
- The watchlist and portfolio APIs verify the current user with Supabase Auth. Row-level security restricts access to rows owned by that user. The application uses the Supabase anon key with the user's session.
- The retired browser stream sent an Alpaca key and secret from browser JavaScript. Treat any pair shipped that way as exposed. Rotate it through Alpaca and remove the legacy `NEXT_PUBLIC_ALPACA_API_KEY` and `NEXT_PUBLIC_ALPACA_API_SECRET` settings. This release reads Alpaca credentials only on the server.
- Watchlist and portfolio queries filter by the verified user's ID, and writes derive row ownership from that identity. The protected routes return `401` when session verification fails and `503` when Supabase is unconfigured. The SQL policies also enforce ownership at the database.
- Demo edits use session-local state and never invoke the protected portfolio or watchlist routes. The demo uses no account, privileged key, server session, or database. Search, charts, news, and quotes still use the public market endpoints.
- The insights route verifies the user before processing the request. The demo renders a bundled, illustrative AAPL example with fictional market context. There is no paid inference path for anonymous callers.
- AI Insights allows up to 60 provider attempts per minute and eight in flight per application instance. Matching cached results can still be served when the provider quota is exhausted. Instances and cold starts have independent budgets, so these limits provide no account-wide spending guarantee. A coordinated limit would require a shared store such as Redis, provider spend limits, and a policy for caller quotas and server-sourced metrics.

### Quote polling and freshness

Mounted quote widgets share a browser poller for each asset class. Each poller deduplicates symbols, sorts them to make the requests cacheable, and requests up to 200 symbols at a time. It waits for the current batch cycle to finish before scheduling the next one, normally after 30 seconds. The interval is set in [`lib/market-data-config.ts`](lib/market-data-config.ts). Polling pauses in hidden tabs, resumes when visible, and tears down its listeners and timers when the last subscriber leaves. Historical bars, news, and search results still load on demand.

The snapshot API calls Alpaca with server-side credentials. It coalesces identical in-flight requests in each server instance and allows shared HTTP caches to reuse successful batches for 15 seconds. Polling replaced the direct browser WebSocket so Alpaca credentials stay out of client bundles.

- **Current snapshot** means both the fetch and the provider trade or bar timestamp are less than 90 seconds old.
- **Delayed** means the fetch was recent and the provider timestamp is older, which can happen outside market hours or on an inactive symbol. This label describes quote age and carries no feed latency guarantee.
- **Stale** means the latest refresh failed or omitted a previously valid quote, or the last successful snapshot is at least 90 seconds old. The UI retains the last valid value. Where Alpaca supplies no usable market timestamp, the UI shows the snapshot time and indicates that market time is unavailable.

The pollers honor `Retry-After` and use exponential backoff with jitter, capped at five minutes for transient errors. A provider-supplied retry time can extend that pause. The server also uses Alpaca's quota-reset header when available, and polling for an asset class stops after a permanent authentication or configuration failure until the page reloads. Alpaca quotas depend on the account and feed. The cache, batch limits, and per-instance cooldown reduce pressure, and an account-wide limit would require coordination across server instances. [Alpaca snapshot API](https://docs.alpaca.markets/us/reference/stocksnapshots-1)

### Valuation, charting, and analysis

- **Snapshot lifecycle.** A shared poller supplies quote widgets and cancels requests when views stop needing them. Demo and signed-in portfolios use the same valuation function. It leaves unquoted positions unvalued and recomputes as snapshots change.
- **Market data presentation.** The treemap groups curated symbols by sector and separates tile sizing from return-based coloring. The chart layer transforms historical data into time-ordered price series, and the equity 1D view selects the most recent day represented in the returned bars.
- **Provider cost and latency.** News requests use a five-minute revalidation window. The AI panel starts when price data becomes available and supports manual refresh. The route validates finite metrics and the structured response, applies a ten-second provider timeout, and falls back on provider errors or invalid results. It caches up to 256 results per instance for 60 seconds.

## Testing

```bash
npm test
npm run lint
npx tsc --noEmit
npm run build
npm audit
```

The suite has 26 route and module tests plus an opt-in Chromium regression. [GitHub Actions](.github/workflows/deploy.yml) runs both with TypeScript checks on pull requests and pushes to main. The browser test builds and starts the app with synthetic credentials, exercises demo and personal flows against fixtures, and scans compiled browser assets for private credential markers. The main-branch deployment job builds the production bundle before deployment.

```bash
npx playwright install chromium
RUN_BROWSER_TESTS=1 npm test
```

The Node tests exercise route handlers with mocked Supabase and Anthropic responses. They cover session rejection, user scoping, malformed input, AI cooldown and cache expiry, concurrent duplicate requests, and provider fallback. Deterministic timer tests also cover polling cadence, batching, tab visibility, cancellation, rate-limit recovery, stale quotes, and portfolio valuation. Demo tests exercise isolated initialization and reset, portfolio and watchlist editing, duplicate symbols, restoration and storage validation, and anonymous AI rejection.

To run the database policy fixture, use a fresh disposable PostgreSQL database with a role that can create schemas and roles. The script applies the repository schema, exercises row-level security with two synthetic identities, and rolls back.

```bash
psql -X --dbname market_terminal_disposable --file tests/rls.sql
```

The fixture models Supabase's authenticated role and `auth.uid()`. For hosted verification, use two accounts in a separate Supabase test project to confirm token expiration, auth callbacks, and cross-account access. To smoke-test market data manually, open an equity and a crypto chart with development Alpaca credentials.

## Known limitations

- Snapshots refresh periodically. Feed coverage, exchange hours, and the timestamp of the last trade or bar affect freshness. Closed markets can report delayed quotes even when refreshes succeed.
- Tabs poll independently. HTTP caching can reduce duplicate upstream requests across tabs, and the server coalesces matching requests within an instance. Provider cooldowns and cache state are instance-local.
- Live Claude availability depends on provider configuration, valid quote inputs, and the instance budget. Sample analysis is illustrative and all analysis is informational.
- Demo holdings and watchlists support the bundled stocks and ETFs. Crypto remains available through public search and detail pages. Demo edits stay in the browser session and have no trading or order execution capability.
- Hosted verification still requires a separate Supabase test project and an Alpaca-enabled preview. Run a two-account RLS and sign-in smoke test before production rollout.
