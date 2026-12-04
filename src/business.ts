// Sample seller data (products, daily sales, campaigns) shared by every module.
import { useEffect, useState } from 'react'
import { PRODUCTS, hash, isoDay, rng } from './data'

export const DAYS = 60

export type Product = {
  fsn: string
  sku: string
  name: string
  category: string
  price: number // selling price, ₹
  mrp: number
  cost: number // landed cost per unit, ₹
  commissionPct: number // Flipkart commission
  shippingFee: number // per unit
  stock: number
  rating: number
  reviews: number
  returnRate: number // 0..1
  listingStatus: 'Active' | 'Inactive' | 'Out of stock'
  channel?: string
  costEstimated?: boolean // true until the seller enters a real landed cost
}

const EXTRA = [
  { fsn: 'CABGT4Y8QH2KZM7A', product: 'DuraLink USB-C Cable 1.5 m (2-pack)', category: 'Accessories' },
  { fsn: 'SPKH6X2M9QWE4RTZ', product: 'BoomBox Mini Bluetooth Speaker', category: 'Audio' },
  { fsn: 'TRMGB8K3ZP5YNQ1W', product: 'GroomPro Beard Trimmer T9', category: 'Personal Care' },
]

const BASE: Array<[number, number, number]> = [
  // price, mrp, cost
  [14999, 19999, 10950],
  [1299, 3999, 540],
  [2499, 6999, 1150],
  [1599, 2999, 820],
  [899, 1795, 410],
  [349, 799, 95],
  [1199, 2499, 560],
  [1099, 1999, 470],
]

export const CATALOG: Product[] = [...PRODUCTS, ...EXTRA].map((p, i) => {
  const r = rng(hash(p.fsn))
  const [price, mrp, cost] = BASE[i]
  const stock = i === 6 ? 0 : Math.round(20 + r() * 900)
  return {
    fsn: p.fsn,
    sku: `NE-${p.category.slice(0, 3).toUpperCase()}-${100 + i * 7}`,
    name: p.product,
    category: p.category,
    price, mrp, cost,
    commissionPct: [5, 9, 8, 7, 9, 11, 8, 8][i],
    shippingFee: price > 5000 ? 85 : 55,
    stock,
    rating: Math.round((3.8 + r() * 1.1) * 10) / 10,
    reviews: Math.round(200 + r() * 18000),
    returnRate: Math.round((0.02 + r() * 0.09) * 1000) / 1000,
    listingStatus: stock === 0 ? 'Out of stock' : 'Active',
  }
})

export type DaySales = { date: string; fsn: string; units: number; revenue: number; returns: number }

// Units sold per product per day for the last DAYS days.
export const SALES: DaySales[] = CATALOG.flatMap((p, pi) => {
  const r = rng(hash(p.fsn + 'sales'))
  const base = [6, 48, 22, 18, 30, 70, 0, 14][pi]
  return Array.from({ length: DAYS }, (_, k) => {
    const d = DAYS - 1 - k
    const date = isoDay(-d)
    const dow = new Date(date).getDay()
    const weekend = dow === 0 || dow === 6 ? 1.25 : 1
    const trend = 1 + ((DAYS - d) / DAYS) * 0.25
    const units = pi === 6 && d < 9 ? 0 : Math.max(0, Math.round(base * weekend * trend * (0.7 + r() * 0.6)))
    const returns = Math.round(units * p.returnRate * (0.5 + r()))
    return { date, fsn: p.fsn, units, revenue: units * p.price, returns }
  })
})

export type Campaign = {
  id: string
  name: string
  type: 'Product Listing Ads' | 'Display Ads' | 'Brand Ads' | 'Sponsored Products'
  fsns: string[]
  status: 'Live' | 'Paused' | 'Ended'
  dailyBudget: number
  bidStrategy: 'Auto' | 'Manual CPC'
  cpc: number
  startDate: string
  channel?: string
}

export const SEED_CAMPAIGNS: Campaign[] = [
  { id: 'c1', name: 'Nova X5 – Always On', type: 'Product Listing Ads', fsns: [CATALOG[0].fsn], status: 'Live', dailyBudget: 6000, bidStrategy: 'Auto', cpc: 9.5, startDate: isoDay(-120) },
  { id: 'c2', name: 'Audio – Earbuds Push', type: 'Product Listing Ads', fsns: [CATALOG[1].fsn, CATALOG[6].fsn], status: 'Live', dailyBudget: 3500, bidStrategy: 'Manual CPC', cpc: 4.2, startDate: isoDay(-75) },
  { id: 'c3', name: 'Wearables – Smartwatch Fest', type: 'Display Ads', fsns: [CATALOG[2].fsn], status: 'Live', dailyBudget: 2500, bidStrategy: 'Auto', cpc: 5.8, startDate: isoDay(-40) },
  { id: 'c4', name: 'Power Banks – Defensive', type: 'Product Listing Ads', fsns: [CATALOG[3].fsn], status: 'Paused', dailyBudget: 1200, bidStrategy: 'Manual CPC', cpc: 3.1, startDate: isoDay(-90) },
  { id: 'c5', name: 'Kitchen – Kettle Brand Store', type: 'Brand Ads', fsns: [CATALOG[4].fsn], status: 'Live', dailyBudget: 1500, bidStrategy: 'Auto', cpc: 2.7, startDate: isoDay(-30) },
  { id: 'c6', name: 'Diwali Mega Sale', type: 'Display Ads', fsns: CATALOG.slice(0, 5).map((p) => p.fsn), status: 'Ended', dailyBudget: 15000, bidStrategy: 'Auto', cpc: 7.4, startDate: isoDay(-58) },
]

export type CampaignDay = { date: string; id: string; spend: number; impressions: number; clicks: number; orders: number; sales: number }

/** Real daily ad rows from the API, keyed by campaign id (filled by src/live.ts). */
export const LIVE_AD_DAYS: Record<string, CampaignDay[]> = {}

export function campaignDays(c: Campaign): CampaignDay[] {
  const real = LIVE_AD_DAYS[c.id]
  if (real || STORE.live) {
    const byDate = new Map((real ?? []).map((d) => [d.date, d]))
    return Array.from({ length: DAYS }, (_, k) => {
      const date = isoDay(-(DAYS - 1 - k))
      return byDate.get(date) ?? { date, id: c.id, spend: 0, impressions: 0, clicks: 0, orders: 0, sales: 0 }
    })
  }
  const r = rng(hash(c.id + c.name))
  const quality = 0.6 + r() * 0.9
  const avgPrice = c.fsns.reduce((s, f) => s + (CATALOG.find((p) => p.fsn === f)?.price ?? 0), 0) / c.fsns.length
  return Array.from({ length: DAYS }, (_, k) => {
    const d = DAYS - 1 - k
    const date = isoDay(-d)
    const running = date >= c.startDate && !(c.status === 'Ended' && d < 40) && !(c.status === 'Paused' && d < 12)
    if (!running) return { date, id: c.id, spend: 0, impressions: 0, clicks: 0, orders: 0, sales: 0 }
    const spend = Math.round(c.dailyBudget * (0.55 + r() * 0.45))
    const clicks = Math.round(spend / c.cpc)
    const impressions = Math.round(clicks / (0.008 + r() * 0.02))
    const orders = Math.round(clicks * (0.003 + r() * 0.008) * quality)
    return { date, id: c.id, spend, impressions, clicks, orders, sales: Math.round(orders * avgPrice) }
  })
}

export function sum<T>(rows: T[], f: (r: T) => number) {
  return rows.reduce((s, r) => s + f(r), 0)
}

export const inr = (n: number, compact = false) => {
  if (compact) {
    if (Math.abs(n) >= 1e7) return `₹${(n / 1e7).toFixed(2)}Cr`
    if (Math.abs(n) >= 1e5) return `₹${(n / 1e5).toFixed(2)}L`
    if (Math.abs(n) >= 1e3) return `₹${(n / 1e3).toFixed(1)}K`
  }
  return `₹${Math.round(n).toLocaleString('en-IN')}`
}
export const num = (n: number) => Math.round(n).toLocaleString('en-IN')
export const pct = (n: number, digits = 1) => `${(n * 100).toFixed(digits)}%`

/** Percentage change between two numbers, or null when the base is zero. */
export const delta = (now: number, before: number) => (before ? (now - before) / before : null)

export function inLastDays(date: string, days: number, offset = 0) {
  return date > isoDay(-(days + offset)) && date <= isoDay(-offset)
}

/** Storage settings: live data gets its own namespace so sample edits never leak into it. */
export const STORE = { live: false, volatile: new Set<string>() }

/** useState backed by localStorage. Keys in STORE.volatile are not persisted in live mode. */
export function useStored<T>(key: string, initial: T | (() => T)) {
  const full = (STORE.live ? 'datafuel:live:' : 'datafuel:') + key
  const persist = !(STORE.live && STORE.volatile.has(key))
  const [v, setV] = useState<T>(() => {
    try {
      const s = persist ? localStorage.getItem(full) : null
      if (s) return JSON.parse(s) as T
    } catch { /* ignore bad JSON */ }
    return typeof initial === 'function' ? (initial as () => T)() : initial
  })
  useEffect(() => {
    if (persist) localStorage.setItem(full, JSON.stringify(v))
  }, [full, persist, v])
  return [v, setV] as const
}

export function downloadCsv(name: string, header: string[], rows: (string | number | null)[][]) {
  const esc = (x: unknown) => {
    const s = x == null ? '' : String(x)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const csv = [header, ...rows].map((r) => r.map(esc).join(',')).join('\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}
