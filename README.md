# Datafuel

Marketplace intelligence for Flipkart sellers: sales, ads, keyword ranks, inventory and profit in one app.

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

## Run locally

```bash
npm install
npm run dev
```

```bash
npm run build
```

## Data

The app currently runs on generated sample data (`src/data.ts`, `src/business.ts`). Changes you make (keywords, campaigns, prices, stock, settings) are saved in the browser's localStorage. To go live, replace those modules with calls to your backend or the Flipkart Seller APIs.

## Deploy

`vercel.json` (Vercel) and `public/_redirects` (Netlify) rewrite every path to `index.html`, so deep links work.
