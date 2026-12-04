// Loads real marketplace data from the Datafuel API before the app renders.
// If the API is not running or nothing is connected yet, the app stays on sample data.
import { CATALOG, LIVE_AD_DAYS, SALES, SEED_CAMPAIGNS, STORE, type Campaign, type CampaignDay, type DaySales, type Product } from './business'
import { PRODUCTS, SAMPLE_KEYWORDS } from './data'

export type Channel = 'all' | 'amazon' | 'flipkart'

export const LIVE = {
  live: false,
  apiUp: false,
  lastSyncAt: null as number | null,
  channel: (localStorage.getItem('datafuel:channel') as Channel) || 'all',
  channels: [] as Exclude<Channel, 'all'>[],
}

export const CHANNEL_LABEL: Record<Channel, string> = { all: 'All channels', amazon: 'Amazon', flipkart: 'Flipkart' }

export function setChannel(c: Channel) {
  localStorage.setItem('datafuel:channel', c)
  window.location.reload() // data is loaded once at start-up
}

type Dataset = {
  live: boolean
  lastSyncAt: number | null
  products: (Product & { channel: string })[]
  sales: (DaySales & { channel: string })[]
  campaigns: (Campaign & { channel: string })[]
  adDays: (CampaignDay & { channel: string })[]
}

const replace = <T,>(target: T[], items: T[]) => { target.splice(0, target.length, ...items) }

export async function loadLive() {
  try {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 2500)
    const res = await fetch('/api/dataset', { signal: ctrl.signal })
    clearTimeout(timer)
    if (!res.ok || !res.headers.get('content-type')?.includes('json')) return
    LIVE.apiUp = true
    const d = (await res.json()) as Dataset
    LIVE.lastSyncAt = d.lastSyncAt
    if (!d.live) return
    LIVE.live = true
    STORE.live = true
    SAMPLE_KEYWORDS.on = false
    STORE.volatile.add('campaigns') // always show the latest synced campaigns
    LIVE.channels = [...new Set(d.products.map((p) => p.channel).concat(d.campaigns.map((c) => c.channel)))] as Exclude<Channel, 'all'>[]
    if (LIVE.channel !== 'all' && !LIVE.channels.includes(LIVE.channel)) LIVE.channel = 'all'
    const keep = (x: { channel: string }) => LIVE.channel === 'all' || x.channel === LIVE.channel

    replace(CATALOG, d.products.filter(keep))
    replace(SALES, d.sales.filter(keep))
    replace(SEED_CAMPAIGNS, d.campaigns.filter(keep))
    for (const a of d.adDays.filter(keep)) (LIVE_AD_DAYS[a.id] ??= []).push(a)
    replace(PRODUCTS, CATALOG.map((p) => ({ fsn: p.fsn, product: p.name, category: p.category })))
  } catch {
    // API not reachable: keep sample data.
  }
}
