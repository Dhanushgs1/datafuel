// Sample data and helpers for the Flipkart Keyword Tracker.
// Everything is generated deterministically so the demo looks the same on each load.

export type RankPoint = { date: string; organic: number | null; sponsored: number | null }

export type TrackedKeyword = {
  id: string
  keyword: string
  fsn: string
  product: string
  category: string
  pincode: string
  searchVolume: number
  history: RankPoint[] // oldest first, one point per day
  addedAt: string
}

/** Turned off in live mode so sample keywords aren't shown against real products. */
export const SAMPLE_KEYWORDS = { on: true }

export const HISTORY_DAYS = 30
export const RESULTS_PER_PAGE = 40 // Flipkart search shows ~40 listings per page

export const PRODUCTS: { fsn: string; product: string; category: string }[] = [
  { fsn: 'MOBGHWFHUYWGB5F2', product: 'Nova X5 5G (Midnight Blue, 128 GB)', category: 'Mobiles' },
  { fsn: 'ACCGF3ZYH8RZQKXN', product: 'BassPods Pro TWS Earbuds', category: 'Audio' },
  { fsn: 'SMWGJ7Q9PZHZ8YVE', product: 'FitPulse 2 Smartwatch 1.96"', category: 'Wearables' },
  { fsn: 'PWBFZ8N4XKQHYG2T', product: 'ChargeMax 20000 mAh Power Bank', category: 'Accessories' },
  { fsn: 'KTAGH2YQ7MZB4WXE', product: 'BrewEase 1.5 L Electric Kettle', category: 'Home & Kitchen' },
]

const SEED_KEYWORDS: Array<[string, number, number]> = [
  // keyword, product index, monthly search volume
  ['5g mobile under 15000', 0, 246000],
  ['nova x5 5g', 0, 54000],
  ['best 5g phone', 0, 181000],
  ['128gb mobile', 0, 73000],
  ['tws earbuds', 1, 301000],
  ['bluetooth earbuds under 1000', 1, 212000],
  ['earbuds with anc', 1, 48000],
  ['smart watch', 2, 422000],
  ['smartwatch for men', 2, 166000],
  ['calling smartwatch', 2, 98000],
  ['power bank 20000mah', 3, 135000],
  ['fast charging power bank', 3, 61000],
  ['electric kettle', 4, 205000],
  ['kettle 1.5 litre', 4, 39000],
]

// Small seeded PRNG (mulberry32) so ranks are stable between reloads.
export function rng(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function hash(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

export function isoDay(offsetFromToday: number) {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() + offsetFromToday)
  return d.toISOString().slice(0, 10)
}

export function generateHistory(seedText: string, days = HISTORY_DAYS): RankPoint[] {
  const r = rng(hash(seedText))
  let organic = 4 + Math.floor(r() * 110)
  const drift = (r() - 0.55) * 1.6 // negative drift = improving rank
  const hasAds = r() > 0.35
  let sponsored = 1 + Math.floor(r() * 18)
  const out: RankPoint[] = []
  for (let i = days - 1; i >= 0; i--) {
    organic = Math.max(1, Math.round(organic + drift + (r() - 0.5) * 6))
    sponsored = Math.max(1, Math.min(40, Math.round(sponsored + (r() - 0.5) * 4)))
    const missing = r() < 0.03
    out.push({
      date: isoDay(-i),
      organic: missing ? null : organic > 200 ? null : organic,
      sponsored: hasAds && r() > 0.1 ? sponsored : null,
    })
  }
  return out
}

export function seedKeywords(): TrackedKeyword[] {
  if (!SAMPLE_KEYWORDS.on) return []
  return SEED_KEYWORDS.map(([keyword, pi, volume], i) => {
    const p = PRODUCTS[pi]
    return {
      id: `kw-${i + 1}`,
      keyword,
      fsn: p.fsn,
      product: p.product,
      category: p.category,
      pincode: '560001',
      searchVolume: volume,
      history: generateHistory(keyword + p.fsn),
      addedAt: isoDay(-HISTORY_DAYS),
    }
  })
}

/** Latest non-null value in the last `window` days (window 1 = today only). */
export function latest(history: RankPoint[], key: 'organic' | 'sponsored'): number | null {
  for (let i = history.length - 1; i >= 0; i--) {
    const v = history[i][key]
    if (v != null) return v
  }
  return null
}

/** Rank `days` ago (or the closest earlier known value). */
export function rankDaysAgo(history: RankPoint[], key: 'organic' | 'sponsored', days: number) {
  const end = Math.max(0, history.length - 1 - days)
  for (let i = end; i >= 0; i--) {
    const v = history[i][key]
    if (v != null) return v
  }
  return null
}

/** Positive = improved (moved up the results). */
export function rankChange(history: RankPoint[], key: 'organic' | 'sponsored', days: number) {
  const now = latest(history, key)
  const before = rankDaysAgo(history, key, days)
  if (now == null || before == null) return null
  return before - now
}

export function pageOf(rank: number | null) {
  return rank == null ? null : Math.ceil(rank / RESULTS_PER_PAGE)
}

export function formatVolume(n: number) {
  if (n >= 100000) return `${(n / 100000).toFixed(1).replace(/\.0$/, '')}L`
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}K`
  return String(n)
}

export function toCsv(rows: TrackedKeyword[]) {
  const head = ['Keyword', 'FSN', 'Product', 'Pincode', 'Search volume', 'Organic rank', 'Sponsored rank', 'Organic change (7d)', 'Page']
  const esc = (v: unknown) => {
    const s = v == null ? '' : String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const lines = rows.map((k) => {
    const o = latest(k.history, 'organic')
    return [k.keyword, k.fsn, k.product, k.pincode, k.searchVolume, o ?? 'Not ranked', latest(k.history, 'sponsored') ?? '', rankChange(k.history, 'organic', 7) ?? '', pageOf(o) ?? '']
      .map(esc)
      .join(',')
  })
  return [head.join(','), ...lines].join('\n')
}
