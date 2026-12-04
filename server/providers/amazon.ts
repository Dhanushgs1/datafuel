// Amazon: Selling Partner API (orders, inventory) and Amazon Ads API (Sponsored Products).
import { gunzipSync } from 'node:zlib'
import { amazon, base, MOCK, PUBLIC_URL } from '../config.ts'
import { db, tx } from '../db.ts'
import { day, daysAgo, getConnection, http, saveConnection, updateAccessToken, type Provider } from '../connections.ts'

const SP_REDIRECT = `${PUBLIC_URL}/api/oauth/amazon_sp/callback`
const ADS_REDIRECT = `${PUBLIC_URL}/api/oauth/amazon_ads/callback`

export function spConfigured() {
  return MOCK || !!(amazon.spAppId && amazon.spClientId && amazon.spClientSecret)
}
export function adsConfigured() {
  return MOCK || !!(amazon.adsClientId && amazon.adsClientSecret)
}

// ---------------- OAuth ----------------

/** Seller Central consent page. Amazon redirects back with spapi_oauth_code + selling_partner_id. */
export function spAuthUrl(state: string) {
  const u = new URL(base(`${amazon.sellerCentral}/apps/authorize/consent`, 'amazon/consent'))
  u.searchParams.set('application_id', amazon.spAppId || 'mock-app')
  u.searchParams.set('state', state)
  u.searchParams.set('redirect_uri', SP_REDIRECT)
  if (amazon.spDraftApp) u.searchParams.set('version', 'beta')
  return u.toString()
}

export function adsAuthUrl(state: string) {
  const u = new URL(base(amazon.adsAuthUrl, 'amazon/ads-consent'))
  u.searchParams.set('client_id', amazon.adsClientId || 'mock-ads')
  u.searchParams.set('scope', 'advertising::campaign_management')
  u.searchParams.set('response_type', 'code')
  u.searchParams.set('redirect_uri', ADS_REDIRECT)
  u.searchParams.set('state', state)
  return u.toString()
}

type LwaToken = { access_token: string; refresh_token?: string; expires_in: number }

function lwa(tokenUrl: string, clientId: string, secret: string, params: Record<string, string>) {
  return http<LwaToken>(base(tokenUrl, 'amazon/token'), {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ ...params, client_id: clientId || 'mock', client_secret: secret || 'mock' }),
  })
}

export async function spCallback(q: Record<string, string>) {
  const code = q.spapi_oauth_code
  if (!code) throw new Error(q.error_description || q.error || 'Amazon did not return an authorization code.')
  const t = await lwa(amazon.lwaTokenUrl, amazon.spClientId, amazon.spClientSecret, { grant_type: 'authorization_code', code, redirect_uri: SP_REDIRECT })
  saveConnection({ provider: 'amazon_sp', accountId: q.selling_partner_id ?? null, accountName: `Amazon seller ${q.selling_partner_id ?? ''}`.trim(), refreshToken: t.refresh_token, accessToken: t.access_token, expiresIn: t.expires_in, extra: { marketplaceId: amazon.marketplaceId } })
}

export async function adsCallback(q: Record<string, string>) {
  if (!q.code) throw new Error(q.error_description || q.error || 'Amazon Ads did not return an authorization code.')
  const t = await lwa(amazon.adsTokenUrl, amazon.adsClientId, amazon.adsClientSecret, { grant_type: 'authorization_code', code: q.code, redirect_uri: ADS_REDIRECT })
  // Pick the advertising profile for the configured country (an account can have several).
  const profiles = await http<Array<{ profileId: number; countryCode: string; accountInfo?: { name?: string; id?: string } }>>(`${base(amazon.adsEndpoint, 'amazon/ads')}/v2/profiles`, {
    headers: { authorization: `Bearer ${t.access_token}`, 'amazon-advertising-api-clientid': amazon.adsClientId || 'mock' },
  })
  const p = profiles.find((x) => x.countryCode === amazon.adsCountry) ?? profiles[0]
  if (!p) throw new Error(`No Amazon Ads profile found for ${amazon.adsCountry}.`)
  saveConnection({ provider: 'amazon_ads', accountId: String(p.profileId), accountName: p.accountInfo?.name ?? `Ads profile ${p.profileId}`, refreshToken: t.refresh_token, accessToken: t.access_token, expiresIn: t.expires_in, extra: { profileId: p.profileId } })
}

async function accessToken(provider: Extract<Provider, 'amazon_sp' | 'amazon_ads'>) {
  const c = getConnection(provider)
  if (!c?.refreshToken) throw new Error(`${provider} is not connected.`)
  if (c.accessToken && c.accessExpiresAt && c.accessExpiresAt > Date.now()) return c.accessToken
  const sp = provider === 'amazon_sp'
  const t = await lwa(sp ? amazon.lwaTokenUrl : amazon.adsTokenUrl, sp ? amazon.spClientId : amazon.adsClientId, sp ? amazon.spClientSecret : amazon.adsClientSecret, { grant_type: 'refresh_token', refresh_token: c.refreshToken })
  updateAccessToken(provider, t.access_token, t.expires_in, t.refresh_token)
  return t.access_token
}

// ---------------- Selling Partner API sync ----------------

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function sp<T>(path: string, params: Record<string, string> = {}) {
  const u = new URL(base(amazon.spEndpoint, 'amazon/sp') + path)
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v)
  return http<T>(u.toString(), { headers: { 'x-amz-access-token': await accessToken('amazon_sp'), accept: 'application/json' } })
}

type SpOrder = { AmazonOrderId: string; PurchaseDate: string; OrderStatus: string }
type SpItem = { OrderItemId: string; ASIN: string; SellerSKU?: string; Title?: string; QuantityOrdered: number; ItemPrice?: { Amount: string } }

export async function syncAmazonSp(days = 30) {
  const marketplace = amazon.marketplaceId
  // 1) Orders (Orders API is throttled to ~0.5 req/s; http() retries 429s).
  const orders: SpOrder[] = []
  let next: string | undefined
  do {
    const r = await sp<{ payload: { Orders: SpOrder[]; NextToken?: string } }>('/orders/v0/orders', next
      ? { MarketplaceIds: marketplace, NextToken: next }
      : { MarketplaceIds: marketplace, CreatedAfter: daysAgo(days).toISOString() })
    orders.push(...r.payload.Orders)
    next = r.payload.NextToken
  } while (next)

  // Skip orders whose lines we already stored (unless still pending, when prices can change).
  const known = new Set((db.prepare("SELECT DISTINCT order_id FROM order_items WHERE channel = 'amazon' AND status NOT IN ('Pending', 'Unshipped')").all() as { order_id: string }[]).map((r) => r.order_id))
  const items: Array<SpItem & { order: SpOrder }> = []
  for (const o of orders) {
    if (known.has(o.AmazonOrderId) && o.OrderStatus !== 'Pending') continue
    const r = await sp<{ payload: { OrderItems: SpItem[] } }>(`/orders/v0/orders/${encodeURIComponent(o.AmazonOrderId)}/orderItems`)
    items.push(...r.payload.OrderItems.map((i) => ({ ...i, order: o })))
    if (!MOCK) await sleep(500)
  }

  // 2) FBA inventory (seller-fulfilled stock is not in this API).
  const inv: Array<{ asin: string; sellerSku: string; productName: string; totalQuantity: number }> = []
  next = undefined
  do {
    const r: { payload: { inventorySummaries: typeof inv }; pagination?: { nextToken?: string } } = await sp<{ payload: { inventorySummaries: typeof inv }; pagination?: { nextToken?: string } }>('/fba/inventory/v1/summaries', {
      granularityType: 'Marketplace', granularityId: marketplace, marketplaceIds: marketplace, details: 'true', ...(next ? { nextToken: next } : {}),
    })
    inv.push(...r.payload.inventorySummaries)
    next = r.pagination?.nextToken
  } while (next)

  tx(() => {
    const putItem = db.prepare(`INSERT OR REPLACE INTO order_items (channel, order_id, line_id, product_id, sku, order_date, quantity, revenue, status, returned)
      VALUES ('amazon', ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    const putProduct = db.prepare(`INSERT INTO products (channel, product_id, sku, name, price, stock, status, updated_at) VALUES ('amazon', ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(channel, product_id) DO UPDATE SET sku = COALESCE(excluded.sku, sku), name = COALESCE(excluded.name, name),
        price = COALESCE(excluded.price, price), stock = COALESCE(excluded.stock, stock), status = excluded.status, updated_at = excluded.updated_at`)
    for (const i of items) {
      const revenue = Number(i.ItemPrice?.Amount ?? 0)
      putItem.run(i.order.AmazonOrderId, i.OrderItemId, i.ASIN, i.SellerSKU ?? null, day(i.order.PurchaseDate), i.QuantityOrdered, revenue, i.order.OrderStatus, 0)
      putProduct.run(i.ASIN, i.SellerSKU ?? null, i.Title ?? null, i.QuantityOrdered ? revenue / i.QuantityOrdered : null, null, 'Active', Date.now())
    }
    for (const s of inv) putProduct.run(s.asin, s.sellerSku, s.productName, null, s.totalQuantity, s.totalQuantity > 0 ? 'Active' : 'Out of stock', Date.now())
  })
  return `${orders.length} orders, ${items.length} new order lines, ${inv.length} inventory rows`
}

// ---------------- Amazon Ads sync ----------------

async function ads<T>(path: string, init: RequestInit & { contentType?: string } = {}) {
  const c = getConnection('amazon_ads')
  const headers: Record<string, string> = {
    authorization: `Bearer ${await accessToken('amazon_ads')}`,
    'amazon-advertising-api-clientid': amazon.adsClientId || 'mock',
    'amazon-advertising-api-scope': String(c?.extra.profileId ?? ''),
  }
  if (init.contentType) { headers['content-type'] = init.contentType; headers.accept = init.contentType }
  return http<T>(base(amazon.adsEndpoint, 'amazon/ads') + path, { ...init, headers })
}

type AdRow = { date: string; campaignId: string | number; impressions: number; clicks: number; cost: number; purchases14d: number; sales14d: number }

async function adsReport(startDate: string, endDate: string): Promise<AdRow[]> {
  const req = await ads<{ reportId: string }>('/reporting/reports', {
    method: 'POST', contentType: 'application/vnd.createasyncreportrequest.v3+json',
    body: JSON.stringify({
      name: `datafuel-sp-${startDate}-${endDate}`, startDate, endDate,
      configuration: { adProduct: 'SPONSORED_PRODUCTS', groupBy: ['campaign'], columns: ['date', 'campaignId', 'impressions', 'clicks', 'cost', 'purchases14d', 'sales14d'], reportTypeId: 'spCampaigns', timeUnit: 'DAILY', format: 'GZIP_JSON' },
    }),
  })
  for (let i = 0; i < 40; i++) {
    const s = await ads<{ status: string; url?: string; failureReason?: string }>(`/reporting/reports/${req.reportId}`)
    if (s.status === 'COMPLETED' && s.url) {
      const res = await fetch(s.url)
      return JSON.parse(gunzipSync(Buffer.from(await res.arrayBuffer())).toString('utf8')) as AdRow[]
    }
    if (s.status === 'FAILED') throw new Error(`Amazon Ads report failed: ${s.failureReason ?? 'unknown reason'}`)
    await sleep(MOCK ? 50 : 15000)
  }
  throw new Error('Amazon Ads report is still being generated; it will be picked up on the next sync.')
}

type SpCampaign = { campaignId: string; name: string; state: string; budget?: { budget: number }; startDate?: string; dynamicBidding?: { strategy?: string } }

export async function syncAmazonAds(days = 30) {
  // 1) Campaign settings
  const campaigns: SpCampaign[] = []
  let nextToken: string | undefined
  do {
    const r = await ads<{ campaigns: SpCampaign[]; nextToken?: string }>('/sp/campaigns/list', {
      method: 'POST', contentType: 'application/vnd.spCampaign.v3+json', body: JSON.stringify({ maxResults: 100, ...(nextToken ? { nextToken } : {}) }),
    })
    campaigns.push(...r.campaigns)
    nextToken = r.nextToken
  } while (nextToken)

  // 2) Daily campaign reports (async: request, poll, download gzip JSON). Max 31 days per report.
  const rows: AdRow[] = []
  for (let end = 1; end <= days; end += 31) {
    rows.push(...await adsReport(day(daysAgo(Math.min(days, end + 30))), day(daysAgo(end))))
  }

  tx(() => {
    const putC = db.prepare(`INSERT OR REPLACE INTO campaigns (channel, campaign_id, name, type, status, daily_budget, bid_strategy, start_date) VALUES ('amazon', ?, ?, 'Sponsored Products', ?, ?, ?, ?)`)
    for (const c of campaigns) {
      putC.run(String(c.campaignId), c.name, c.state === 'ENABLED' ? 'Live' : c.state === 'PAUSED' ? 'Paused' : 'Ended', c.budget?.budget ?? 0,
        c.dynamicBidding?.strategy === 'MANUAL' ? 'Manual CPC' : 'Auto', c.startDate ? `${c.startDate}`.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3') : null)
    }
    const putD = db.prepare(`INSERT OR REPLACE INTO ad_daily (channel, campaign_id, date, impressions, clicks, spend, orders, sales) VALUES ('amazon', ?, ?, ?, ?, ?, ?, ?)`)
    for (const r of rows) putD.run(String(r.campaignId), r.date, r.impressions, r.clicks, r.cost, r.purchases14d, r.sales14d)
  })
  return `${campaigns.length} campaigns, ${rows.length} daily report rows`
}
