// Stored marketplace connections and a small HTTP helper used by every provider.
import { randomBytes } from 'node:crypto'
import { db, type Row } from './db.ts'
import { decrypt, encrypt } from './crypto.ts'

export type Provider = 'amazon_sp' | 'amazon_ads' | 'flipkart'
export const PROVIDERS: Provider[] = ['amazon_sp', 'amazon_ads', 'flipkart']

export type Connection = {
  provider: Provider
  accountId: string | null
  accountName: string | null
  refreshToken: string | null
  accessToken: string | null
  accessExpiresAt: number | null
  extra: Record<string, unknown>
  status: string
  lastSyncAt: number | null
  lastError: string | null
  connectedAt: number
}

export function getConnection(provider: Provider): Connection | null {
  const r = db.prepare('SELECT * FROM connections WHERE provider = ?').get(provider) as Row | undefined
  if (!r) return null
  return {
    provider,
    accountId: r.account_id as string | null,
    accountName: r.account_name as string | null,
    refreshToken: r.refresh_token ? decrypt(r.refresh_token as string) : null,
    accessToken: r.access_token ? decrypt(r.access_token as string) : null,
    accessExpiresAt: r.access_expires_at as number | null,
    extra: JSON.parse((r.extra as string) || '{}'),
    status: r.status as string,
    lastSyncAt: r.last_sync_at as number | null,
    lastError: r.last_error as string | null,
    connectedAt: r.connected_at as number,
  }
}

export function saveConnection(c: { provider: Provider; accountId?: string | null; accountName?: string | null; refreshToken?: string | null; accessToken?: string | null; expiresIn?: number; extra?: Record<string, unknown> }) {
  db.prepare(`
    INSERT INTO connections (provider, account_id, account_name, refresh_token, access_token, access_expires_at, extra, status, connected_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'connected', ?)
    ON CONFLICT(provider) DO UPDATE SET
      account_id = excluded.account_id, account_name = excluded.account_name,
      refresh_token = COALESCE(excluded.refresh_token, connections.refresh_token),
      access_token = excluded.access_token, access_expires_at = excluded.access_expires_at,
      extra = excluded.extra, status = 'connected', last_error = NULL
  `).run(
    c.provider, c.accountId ?? null, c.accountName ?? null,
    c.refreshToken ? encrypt(c.refreshToken) : null,
    c.accessToken ? encrypt(c.accessToken) : null,
    c.expiresIn ? Date.now() + (c.expiresIn - 60) * 1000 : null,
    JSON.stringify(c.extra ?? {}), Date.now(),
  )
}

export function updateAccessToken(provider: Provider, accessToken: string, expiresIn: number, refreshToken?: string) {
  db.prepare('UPDATE connections SET access_token = ?, access_expires_at = ?, refresh_token = COALESCE(?, refresh_token) WHERE provider = ?')
    .run(encrypt(accessToken), Date.now() + (expiresIn - 60) * 1000, refreshToken ? encrypt(refreshToken) : null, provider)
}

export function setStatus(provider: Provider, status: string, error: string | null = null, synced = false) {
  db.prepare(`UPDATE connections SET status = ?, last_error = ?${synced ? ', last_sync_at = ?' : ''} WHERE provider = ?`)
    .run(...(synced ? [status, error, Date.now(), provider] : [status, error, provider]))
}

export function deleteConnection(provider: Provider) {
  db.prepare('DELETE FROM connections WHERE provider = ?').run(provider)
}

// --- OAuth state (CSRF protection for the connect flow) ---
export function newState(provider: Provider) {
  const state = randomBytes(18).toString('base64url')
  db.prepare('DELETE FROM oauth_states WHERE created_at < ?').run(Date.now() - 15 * 60 * 1000)
  db.prepare('INSERT INTO oauth_states (state, provider, created_at) VALUES (?, ?, ?)').run(state, provider, Date.now())
  return state
}

export function consumeState(state: string | undefined, provider: Provider) {
  if (!state) return false
  const r = db.prepare('SELECT * FROM oauth_states WHERE state = ? AND provider = ? AND created_at > ?').get(state, provider, Date.now() - 15 * 60 * 1000)
  db.prepare('DELETE FROM oauth_states WHERE state = ?').run(state)
  return !!r
}

// --- HTTP ---
export class HttpError extends Error {
  status: number
  body: string
  constructor(status: number, body: string, url: string) {
    super(`HTTP ${status} from ${new URL(url).host}${new URL(url).pathname}: ${body.slice(0, 300)}`)
    this.status = status
    this.body = body
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** fetch + JSON with retries on 429/5xx (marketplace APIs throttle aggressively). */
export async function http<T = unknown>(url: string, init: RequestInit = {}, tries = 5): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, init)
    const text = await res.text()
    if (res.ok) return (text ? JSON.parse(text) : {}) as T
    if ((res.status === 429 || res.status >= 500) && attempt < tries) {
      const retryAfter = Number(res.headers.get('retry-after')) * 1000
      await sleep(retryAfter || Math.min(30000, 1000 * 2 ** attempt))
      continue
    }
    throw new HttpError(res.status, text, url)
  }
}

export const day = (d: Date | string) => new Date(d).toISOString().slice(0, 10)
export const daysAgo = (n: number) => new Date(Date.now() - n * 86400000)
