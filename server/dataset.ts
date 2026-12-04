// Turns stored marketplace data into the shapes the React app uses (see src/business.ts).
import { db } from './db.ts'

type P = { channel: string; product_id: string; sku: string | null; name: string | null; category: string | null; price: number | null; mrp: number | null; stock: number | null; status: string | null }

// Defaults until the seller enters real costs on the Products page.
const FEES = { amazon: { commissionPct: 9, shippingFee: 65 }, flipkart: { commissionPct: 10, shippingFee: 60 } } as const
const DAYS = 60

export function buildDataset() {
  const since = new Date(Date.now() - DAYS * 86400000).toISOString().slice(0, 10)
  const sales = db.prepare(`SELECT channel, product_id AS fsn, order_date AS date, SUM(quantity) AS units, SUM(revenue) AS revenue,
      SUM(CASE WHEN returned = 1 THEN quantity ELSE 0 END) AS returns
    FROM order_items WHERE order_date >= ? AND status NOT IN ('Canceled', 'CANCELLED') GROUP BY channel, product_id, order_date ORDER BY order_date`).all(since) as Array<{ channel: string; fsn: string; date: string; units: number; revenue: number; returns: number }>

  const products = (db.prepare('SELECT * FROM products').all() as P[]).map((p) => {
    const own = sales.filter((s) => s.fsn === p.product_id)
    const units = own.reduce((a, s) => a + s.units, 0), returns = own.reduce((a, s) => a + s.returns, 0)
    const price = p.price ?? 0
    const ch = p.channel as keyof typeof FEES
    return {
      fsn: p.product_id, sku: p.sku ?? p.product_id, name: p.name ?? p.product_id, category: p.category ?? (ch === 'amazon' ? 'Amazon' : 'Flipkart'),
      channel: p.channel, price, mrp: p.mrp ?? price, cost: Math.round(price * 0.55), costEstimated: true,
      commissionPct: FEES[ch]?.commissionPct ?? 10, shippingFee: FEES[ch]?.shippingFee ?? 60,
      stock: p.stock ?? 0, rating: 0, reviews: 0, returnRate: units ? returns / units : 0,
      listingStatus: (p.status as 'Active' | 'Inactive' | 'Out of stock') ?? 'Active',
    }
  })

  const adDays = db.prepare(`SELECT channel, campaign_id AS id, date, spend, impressions, clicks, orders, sales FROM ad_daily WHERE date >= ? ORDER BY date`).all(since) as Array<{ id: string; spend: number; clicks: number }>
  const campaigns = (db.prepare('SELECT * FROM campaigns').all() as Array<Record<string, string | number | null>>).map((c) => {
    const rows = adDays.filter((d) => d.id === c.campaign_id)
    const spend = rows.reduce((a, r) => a + r.spend, 0), clicks = rows.reduce((a, r) => a + r.clicks, 0)
    return { id: String(c.campaign_id), channel: c.channel, name: c.name, type: c.type, fsns: [] as string[], status: c.status, dailyBudget: c.daily_budget ?? 0, bidStrategy: c.bid_strategy ?? 'Auto', cpc: clicks ? +(spend / clicks).toFixed(2) : 0, startDate: c.start_date ?? since }
  })

  const lastSync = db.prepare('SELECT MAX(last_sync_at) AS t FROM connections').get() as { t: number | null }
  return { live: products.length > 0 || campaigns.length > 0, lastSyncAt: lastSync.t, products, sales, campaigns, adDays }
}
