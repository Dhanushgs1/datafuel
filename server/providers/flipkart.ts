// Flipkart Seller API: orders/shipments, returns and listings (price + stock).
// Flipkart Ads has no public API (partner access only), so ad data is not synced here.
import { base, flipkart, MOCK, PUBLIC_URL } from '../config.ts'
import { db, tx } from '../db.ts'
import { day, daysAgo, getConnection, http, saveConnection, updateAccessToken } from '../connections.ts'

const REDIRECT = `${PUBLIC_URL}/api/oauth/flipkart/callback`
const api = () => base(flipkart.apiBase, 'flipkart')
const basic = () => 'Basic ' + Buffer.from(`${flipkart.clientId || 'mock'}:${flipkart.clientSecret || 'mock'}`).toString('base64')

export function configured() {
  return MOCK || !!(flipkart.clientId && flipkart.clientSecret)
}

export function authUrl(state: string) {
  const u = new URL(`${api()}/oauth-service/oauth/authorize`)
  u.searchParams.set('client_id', flipkart.clientId || 'mock')
  u.searchParams.set('redirect_uri', REDIRECT)
  u.searchParams.set('response_type', 'code')
  u.searchParams.set('scope', 'Seller_Api')
  u.searchParams.set('state', state)
  return u.toString()
}

type Token = { access_token: string; refresh_token?: string; expires_in: number; seller_id?: string }

function token(params: Record<string, string>) {
  const u = new URL(`${api()}/oauth-service/oauth/token`)
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v)
  return http<Token>(u.toString(), { headers: { authorization: basic() } })
}

export async function callback(q: Record<string, string>) {
  if (!q.code) throw new Error(q.error_description || q.error || 'Flipkart did not return an authorization code.')
  const t = await token({ grant_type: 'authorization_code', code: q.code, redirect_uri: REDIRECT, state: q.state ?? '' })
  saveConnection({ provider: 'flipkart', accountId: t.seller_id ?? null, accountName: t.seller_id ? `Flipkart seller ${t.seller_id}` : 'Flipkart seller', refreshToken: t.refresh_token, accessToken: t.access_token, expiresIn: t.expires_in })
}

async function accessToken() {
  const c = getConnection('flipkart')
  if (!c) throw new Error('Flipkart is not connected.')
  if (c.accessToken && c.accessExpiresAt && c.accessExpiresAt > Date.now()) return c.accessToken
  if (!c.refreshToken) throw new Error('Flipkart access has expired. Reconnect Flipkart.')
  const t = await token({ grant_type: 'refresh_token', refresh_token: c.refreshToken, redirect_uri: REDIRECT })
  updateAccessToken('flipkart', t.access_token, t.expires_in, t.refresh_token)
  return t.access_token
}

async function fk<T>(path: string, init: RequestInit = {}) {
  const url = path.startsWith('http') ? path : `${api()}${path}`
  return http<T>(url, { ...init, headers: { authorization: `Bearer ${await accessToken()}`, 'content-type': 'application/json', ...init.headers } })
}

type FkItem = { orderItemId: string; orderId: string; fsn: string; sku: string; title?: string; quantity: number; orderDate: string; status: string; priceComponents?: { sellingPrice?: number; totalPrice?: number } }
type FkShipments = { shipments: Array<{ orderItems: FkItem[] }>; hasMore: boolean; nextPageUrl?: string }

const PRE = ['APPROVED', 'PACKING_IN_PROGRESS', 'PACKED', 'FORM_FAILED', 'READY_TO_DISPATCH']
const POST = ['SHIPPED', 'DELIVERED']

export async function sync(days = 30) {
  const from = daysAgo(days).toISOString(), to = new Date().toISOString()
  const items: FkItem[] = []
  for (const [type, states] of [['preDispatch', PRE], ['postDispatch', POST]] as const) {
    let page: FkShipments = await fk('/sellers/v3/shipments/filter', {
      method: 'POST',
      body: JSON.stringify({ filter: { type, states, orderDate: { from, to } }, pagination: { pageSize: 20 } }),
    })
    items.push(...page.shipments.flatMap((s) => s.orderItems))
    while (page.hasMore && page.nextPageUrl) {
      const next = page.nextPageUrl.startsWith('http') ? page.nextPageUrl : `/sellers${page.nextPageUrl.replace(/^\/sellers/, '')}`
      page = await fk(next)
      items.push(...page.shipments.flatMap((s) => s.orderItems))
    }
  }

  // Customer returns in the same window.
  const returned = new Set<string>()
  let ret: { returnItems?: Array<{ orderItemId: string }>; hasMore?: boolean; nextUrl?: string } = await fk(`/sellers/v2/returns?source=customer_return&createdAfter=${encodeURIComponent(from)}`)
  for (;;) {
    for (const r of ret.returnItems ?? []) returned.add(r.orderItemId)
    if (!ret.hasMore || !ret.nextUrl) break
    ret = await fk(ret.nextUrl)
  }

  // Listings (price + stock) for every SKU we have seen. The API takes up to 10 SKUs per call.
  const skus = [...new Set(items.map((i) => i.sku).concat((db.prepare("SELECT sku FROM products WHERE channel = 'flipkart' AND sku IS NOT NULL").all() as { sku: string }[]).map((r) => r.sku)))]
  type Listing = { product_id?: string; price?: { mrp?: number; selling_price?: number }; locations?: Array<{ inventory?: number }>; listing_status?: string }
  const listings: Record<string, Listing> = {}
  for (let i = 0; i < skus.length; i += 10) {
    const chunk = skus.slice(i, i + 10)
    const r = await fk<{ available?: Record<string, Listing> }>(`/sellers/listings/v3/${chunk.map(encodeURIComponent).join(',')}`)
    Object.assign(listings, r.available ?? {})
  }

  tx(() => {
    const putItem = db.prepare(`INSERT OR REPLACE INTO order_items (channel, order_id, line_id, product_id, sku, order_date, quantity, revenue, status, returned)
      VALUES ('flipkart', ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    const putProduct = db.prepare(`INSERT INTO products (channel, product_id, sku, name, price, mrp, stock, status, updated_at) VALUES ('flipkart', ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(channel, product_id) DO UPDATE SET sku = excluded.sku, name = COALESCE(excluded.name, name), price = COALESCE(excluded.price, price),
        mrp = COALESCE(excluded.mrp, mrp), stock = COALESCE(excluded.stock, stock), status = COALESCE(excluded.status, status), updated_at = excluded.updated_at`)
    for (const i of items) {
      const revenue = i.priceComponents?.totalPrice ?? (i.priceComponents?.sellingPrice ?? 0) * i.quantity
      putItem.run(i.orderId, i.orderItemId, i.fsn, i.sku, day(i.orderDate), i.quantity, revenue, i.status, returned.has(i.orderItemId) ? 1 : 0)
      putProduct.run(i.fsn, i.sku, i.title ?? null, i.priceComponents?.sellingPrice ?? null, null, null, null, Date.now())
    }
    for (const [sku, l] of Object.entries(listings)) {
      const fsn = l.product_id ?? items.find((i) => i.sku === sku)?.fsn
      if (!fsn) continue
      const stock = (l.locations ?? []).reduce((s, x) => s + (x.inventory ?? 0), 0)
      putProduct.run(fsn, sku, null, l.price?.selling_price ?? null, l.price?.mrp ?? null, stock,
        stock === 0 ? 'Out of stock' : l.listing_status === 'ACTIVE' ? 'Active' : 'Inactive', Date.now())
    }
  })
  return `${items.length} order lines, ${returned.size} returns, ${Object.keys(listings).length} listings`
}
