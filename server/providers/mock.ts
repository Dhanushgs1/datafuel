// Fake Amazon + Flipkart APIs (same URL paths and response shapes as the real ones).
// Enabled with MOCK_MARKETPLACES=1 so the full connect → sync → dashboard flow can be tested without credentials.
import express, { Router, type Request } from 'express'
import { gzipSync } from 'node:zlib'
import { PUBLIC_URL } from '../config.ts'

export const mock = Router()
// Amazon Ads uses vendor JSON content types (application/vnd.*+json), so parse every body as JSON.
mock.use(express.json({ type: (req) => /json/.test(String(req.headers['content-type'])) }))

// Deterministic PRNG so mock data is stable.
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const iso = (daysAgo: number, r: () => number) => new Date(Date.now() - daysAgo * 86400000 - Math.floor(r() * 36e6)).toISOString()

const AMZ = [
  { asin: 'B0CKX7M2QJ', sku: 'LK-GHEE-500', title: 'Pure Desi Cow Ghee 500 ml', price: 649, stock: 140, daily: 9 },
  { asin: 'B0CKX8T4RZ', sku: 'LK-HONEY-250', title: 'Raw Forest Honey 250 g', price: 299, stock: 32, daily: 14 },
  { asin: 'B0CL1N9W5D', sku: 'LK-PICKLE-MANGO', title: 'Homemade Mango Pickle 400 g', price: 249, stock: 410, daily: 11 },
  { asin: 'B0CL2P6Y8K', sku: 'LK-SOAP-NEEM-3', title: 'Neem Herbal Soap (Pack of 3)', price: 199, stock: 0, daily: 6 },
]
const FK = [
  { fsn: 'GHEG8ZYQ4KXJ2P7M', sku: 'LK-GHEE-1L', title: 'Pure Desi Cow Ghee 1 L', price: 1199, mrp: 1499, stock: 55, daily: 5 },
  { fsn: 'HNYG7XWT2PLM9QZA', sku: 'LK-HONEY-500', title: 'Raw Forest Honey 500 g', price: 499, mrp: 699, stock: 220, daily: 8 },
  { fsn: 'PCKG5RTY8NBV3XCE', sku: 'LK-PICKLE-LEMON', title: 'Homemade Lemon Pickle 400 g', price: 229, mrp: 299, stock: 12, daily: 7 },
]

function amzOrders() {
  const r = rng(42)
  const out: Array<{ id: string; date: string; status: string; lines: Array<{ p: (typeof AMZ)[number]; qty: number }> }> = []
  for (let d = 60; d >= 0; d--) {
    const n = 8 + Math.floor(r() * 10)
    for (let k = 0; k < n; k++) {
      const p = AMZ[Math.floor(r() * AMZ.length)]
      if (r() > p.daily / 14) continue
      out.push({ id: `402-${String(1000000 + d * 100 + k)}-${String(Math.floor(r() * 9e6))}`, date: iso(d, r), status: d < 2 ? 'Unshipped' : 'Shipped', lines: [{ p, qty: 1 + (r() > 0.85 ? 1 : 0) }] })
    }
  }
  return out
}

// ---------- Amazon ----------
const consentPage = (req: Request, label: string, params: Record<string, string>) => {
  const back = new URL(String(req.query.redirect_uri))
  for (const [k, v] of Object.entries(params)) back.searchParams.set(k, v)
  back.searchParams.set('state', String(req.query.state))
  return `<!doctype html><meta name=viewport content="width=device-width"><body style="font-family:system-ui;display:grid;place-items:center;height:100vh;background:#f1f5f9">
  <div style="background:#fff;padding:32px;border-radius:12px;max-width:420px;box-shadow:0 1px 3px #0002">
  <p style="color:#ea580c;font-weight:600;margin:0 0 4px">Mock marketplace (test mode)</p>
  <h2 style="margin:0 0 12px">Allow Datafuel to access your ${label}?</h2>
  <p style="color:#475569">This page stands in for the real ${label} consent screen while MOCK_MARKETPLACES=1.</p>
  <a id="allow" href="${back}" style="display:inline-block;background:#f97316;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">Allow</a></div>`
}

mock.get('/amazon/consent', (req, res) => { res.send(consentPage(req, 'Amazon Seller Central account', { spapi_oauth_code: 'mock-sp-code', selling_partner_id: 'A1MOCKSELLER' })) })
mock.get('/amazon/ads-consent', (req, res) => { res.send(consentPage(req, 'Amazon Ads account', { code: 'mock-ads-code' })) })
mock.post('/amazon/token', (_req, res) => { res.json({ access_token: 'mock-access-' + Date.now(), refresh_token: 'mock-refresh', expires_in: 3600, token_type: 'bearer' }) })

mock.get('/amazon/sp/orders/v0/orders', (req, res) => {
  if (!req.headers['x-amz-access-token']) { res.status(403).json({ errors: [{ code: 'Unauthorized' }] }); return }
  const all = amzOrders()
  const start = req.query.NextToken ? Number(req.query.NextToken) : 0
  const page = all.slice(start, start + 100)
  res.json({ payload: { Orders: page.map((o) => ({ AmazonOrderId: o.id, PurchaseDate: o.date, OrderStatus: o.status })), ...(start + 100 < all.length ? { NextToken: String(start + 100) } : {}) } })
})
mock.get('/amazon/sp/orders/v0/orders/:id/orderItems', (req, res) => {
  const o = amzOrders().find((x) => x.id === req.params.id)
  if (!o) { res.status(404).json({ errors: [{ code: 'NotFound' }] }); return }
  res.json({ payload: { AmazonOrderId: o.id, OrderItems: o.lines.map((l, i) => ({ OrderItemId: `${o.id}-${i}`, ASIN: l.p.asin, SellerSKU: l.p.sku, Title: l.p.title, QuantityOrdered: l.qty, ItemPrice: { CurrencyCode: 'INR', Amount: String(l.p.price * l.qty) } })) } })
})
mock.get('/amazon/sp/fba/inventory/v1/summaries', (_req, res) => {
  res.json({ payload: { inventorySummaries: AMZ.map((p) => ({ asin: p.asin, sellerSku: p.sku, productName: p.title, totalQuantity: p.stock })) } })
})

mock.get('/amazon/ads/v2/profiles', (_req, res) => { res.json([{ profileId: 3100000000000001, countryCode: 'IN', currencyCode: 'INR', accountInfo: { name: 'Lakshmi Krishna (mock)', id: 'A2MOCK', type: 'seller' } }]) })
const CAMPAIGNS = [
  { campaignId: '3100001', name: 'Ghee – Exact', state: 'ENABLED', budget: { budget: 800 }, startDate: '2026-09-01', dynamicBidding: { strategy: 'LEGACY_FOR_SALES' } },
  { campaignId: '3100002', name: 'Honey – Auto', state: 'ENABLED', budget: { budget: 500 }, startDate: '2026-10-10', dynamicBidding: { strategy: 'AUTO_FOR_SALES' } },
  { campaignId: '3100003', name: 'Pickles – Broad', state: 'PAUSED', budget: { budget: 300 }, startDate: '2026-08-15', dynamicBidding: { strategy: 'MANUAL' } },
]
mock.post('/amazon/ads/sp/campaigns/list', (_req, res) => { res.json({ campaigns: CAMPAIGNS, totalResults: CAMPAIGNS.length }) })
mock.post('/amazon/ads/reporting/reports', (req, res) => { res.json({ reportId: `${req.body.startDate}_${req.body.endDate}`, status: 'PENDING' }) })
mock.get('/amazon/ads/reporting/reports/:id', (req, res) => { res.json({ reportId: req.params.id, status: 'COMPLETED', url: `${PUBLIC_URL}/mock/amazon/report.json.gz?window=${req.params.id}` }) })
mock.get('/amazon/report.json.gz', (req, res) => {
  const [from, to] = String(req.query.window).split('_')
  const r = rng(7), rows = []
  for (let d = 60; d >= 1; d--) {
    const date = new Date(Date.now() - d * 86400000).toISOString().slice(0, 10)
    if (date < from || date > to) { r(); r(); r(); continue }
    for (const c of CAMPAIGNS) {
      if (c.state === 'PAUSED' && d < 10) continue
      const cost = Math.round(c.budget.budget * (0.6 + r() * 0.4))
      const clicks = Math.round(cost / (4 + r() * 3)), purchases = Math.round(clicks * (0.04 + r() * 0.06))
      rows.push({ date, campaignId: Number(c.campaignId), impressions: clicks * (40 + Math.floor(r() * 60)), clicks, cost, purchases14d: purchases, sales14d: purchases * (c.name.startsWith('Ghee') ? 649 : c.name.startsWith('Honey') ? 299 : 249) })
    }
  }
  res.type('application/octet-stream').send(gzipSync(JSON.stringify(rows)))
})

// ---------- Flipkart ----------
mock.get('/flipkart/oauth-service/oauth/authorize', (req, res) => { res.send(consentPage(req, 'Flipkart Seller Hub account', { code: 'mock-fk-code' })) })
mock.get('/flipkart/oauth-service/oauth/token', (req, res) => {
  if (!String(req.headers.authorization).startsWith('Basic ')) { res.status(401).json({ error: 'invalid_client' }); return }
  res.json({ access_token: 'mock-fk-access', refresh_token: 'mock-fk-refresh', expires_in: 3600, token_type: 'bearer', seller_id: 'mockseller01' })
})
function fkItems() {
  const r = rng(99), out = []
  for (let d = 60; d >= 0; d--) for (const p of FK) {
    const n = Math.round(p.daily * (0.6 + r() * 0.8))
    for (let k = 0; k < n; k++) out.push({ orderItemId: `OI${d}${p.sku}${k}`, orderId: `OD${300000 + d * 1000 + k}${p.sku.length}`, fsn: p.fsn, sku: p.sku, title: p.title, quantity: 1, orderDate: iso(d, r), status: d < 2 ? 'APPROVED' : 'DELIVERED', priceComponents: { sellingPrice: p.price, totalPrice: p.price } })
  }
  return out
}
mock.post('/flipkart/sellers/v3/shipments/filter', (req, res) => {
  const pre = req.body?.filter?.type === 'preDispatch'
  const items = fkItems().filter((i) => (i.status === 'APPROVED') === pre)
  res.json({ shipments: items.map((i) => ({ orderItems: [i] })), hasMore: false })
})
mock.get('/flipkart/sellers/v2/returns', (_req, res) => {
  res.json({ returnItems: fkItems().filter((_, i) => i % 23 === 0).map((i) => ({ orderItemId: i.orderItemId })), hasMore: false })
})
mock.get('/flipkart/sellers/listings/v3/:skus', (req, res) => {
  const available: Record<string, unknown> = {}
  for (const sku of req.params.skus.split(',')) {
    const p = FK.find((x) => x.sku === sku)
    if (p) available[sku] = { product_id: p.fsn, listing_status: 'ACTIVE', price: { mrp: p.mrp, selling_price: p.price }, locations: [{ id: 'LOC1', inventory: p.stock }] }
  }
  res.json({ available, unavailable: [] })
})
