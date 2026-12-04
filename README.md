# Datafuel

Marketplace intelligence for Amazon and Flipkart sellers: sales, ads, keyword ranks, inventory and profit in one app.

Built with React 19, TypeScript, Vite and Tailwind CSS 4.

## Modules

| Route | Page | What it does |
| --- | --- | --- |
| `/flipkart/dashboard` | Dashboard | KPIs, sales trend, top products, campaign summary, keyword movers, alerts |
| `/flipkart/keyword-tracker` | Keyword Tracker | Daily organic and sponsored rank per keyword and FSN, 30-day history chart, add or remove keywords, filters, sorting, CSV export |
| `/flipkart/campaigns` | Campaigns | Flipkart Ads performance (ROAS, ACoS, CTR), pause or resume, edit budgets and bids, create campaigns |
| `/flipkart/products` | Products | Catalog with price, discount, rating, stock and 30-day sales; edit price, cost and status |
| `/flipkart/inventory` | Inventory | Days of cover, stock health, reorder suggestions, receive stock |
| `/flipkart/pnl` | Profit & Loss | Net profit after returns, GST, commission, logistics, product cost and ads |
| `/reports` | Reports | CSV downloads and scheduled email reports |
| `/assistant` | AI Assistant | Plain-English Q&A over the store's data (rule-based for now) |
| `/marketplaces` | Marketplaces | Connect Flipkart, Amazon, Meesho, Myntra, JioMart and Shopify |
| `/settings` | Settings | Business profile, GSTIN, alert thresholds, team access |

## Architecture

```
React app (src/)  ──/api──▶  Node API server (server/)  ──▶  Amazon SP-API, Amazon Ads API, Flipkart Seller API
                                   │
                                   └── SQLite (node:sqlite): connections (encrypted tokens), products, orders, campaigns, ad stats
```

- **Connect flow**: Marketplaces page → `/api/oauth/:provider/start` → marketplace consent page → `/api/oauth/:provider/callback` → tokens saved (AES-256-GCM encrypted) → first sync starts.
- **Sync**: on connect, on "Sync now", and every `SYNC_EVERY_HOURS`. Pulls 60 days.
  - `amazon_sp`: orders and order items, FBA inventory
  - `amazon_ads`: Sponsored Products campaigns, daily campaign report
  - `flipkart`: shipments (orders), customer returns, listings (price, MRP, stock)
- **Frontend**: `src/live.ts` loads `/api/dataset` before rendering. With data, every page shows it and a channel switcher (All / Amazon / Flipkart) appears; without it, the app shows sample data.

## Run locally

Node 22.18 or newer (the server uses built-in SQLite and runs TypeScript directly).

```bash
npm install
```

Test the whole flow without API keys (simulated Amazon and Flipkart):

```bash
npm run server:mock
```

```bash
npm run dev
```

Open http://localhost:5173/marketplaces and click Connect.

With real credentials: copy `.env.example` to `.env`, fill it in, then run `npm run server` and `npm run dev`.

## Production

```bash
npm start
```

This builds the React app and serves it together with the API from one Node process (`PORT`, default 8787). Set `PUBLIC_URL` and `APP_URL` to the public address, use HTTPS, and set a fixed `TOKEN_ENCRYPTION_KEY`.

## Getting marketplace API access

| Provider | Where | Redirect URL to register |
| --- | --- | --- |
| Amazon SP-API | Seller Central → Apps and Services → Develop Apps (needs a developer profile approved by Amazon) | `${PUBLIC_URL}/api/oauth/amazon_sp/callback` |
| Amazon Ads API | advertising.amazon.com → API access application | `${PUBLIC_URL}/api/oauth/amazon_ads/callback` |
| Flipkart Seller API | Seller Hub → Developer Access (create a third-party app) | `${PUBLIC_URL}/api/oauth/flipkart/callback` |

## Not built yet

- **Flipkart Ads**: no public API; needs Flipkart ad-tech partner access.
- **Keyword rank checking**: neither marketplace's API reports search ranks. Keywords you add in live mode get simulated ranks until a rank-checker service exists.
- **Writing changes back**: campaign budget/status and price edits stay in Datafuel; they are not sent to the marketplaces yet.
- **Multiple sellers**: one deployment = one business. Multi-tenant accounts (login, per-seller connections) are the next step before offering it to other sellers.
- **Product costs**: start as an estimate (55% of price). Enter real landed costs on the Products page for accurate P&L.
