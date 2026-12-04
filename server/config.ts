// Server configuration, read from environment variables (see .env.example).
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'

// Minimal .env loader so `node server/index.ts` works without extra packages.
if (existsSync('.env')) {
  for (const line of readFileSync('.env', 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '')
  }
}

const env = (k: string, d = '') => process.env[k] ?? d

export const PORT = Number(env('PORT', '8787'))
/** Public URL of this server, used to build OAuth redirect URLs. */
export const PUBLIC_URL = env('PUBLIC_URL', `http://localhost:${PORT}`).replace(/\/$/, '')
/** Where to send the browser after an OAuth flow finishes. */
export const APP_URL = env('APP_URL', 'http://localhost:5173').replace(/\/$/, '')
export const DB_PATH = env('DB_PATH', 'datafuel.db')
/** Simulate Amazon and Flipkart so the whole flow works without real API credentials. */
export const MOCK = env('MOCK_MARKETPLACES', '0') === '1'
/** Hours between automatic syncs (0 turns the scheduler off). */
export const SYNC_EVERY_HOURS = Number(env('SYNC_EVERY_HOURS', '6'))

/** 32-byte key (hex) used to encrypt stored marketplace tokens. */
export const ENCRYPTION_KEY = (() => {
  const k = env('TOKEN_ENCRYPTION_KEY')
  if (/^[0-9a-f]{64}$/i.test(k)) return Buffer.from(k, 'hex')
  if (!MOCK) console.warn('[config] TOKEN_ENCRYPTION_KEY missing or not 64 hex chars: using a random key. Stored tokens will not survive a restart.')
  return randomBytes(32)
})()

export const amazon = {
  // Selling Partner API app (Seller Central > Develop Apps)
  spAppId: env('AMAZON_SP_APP_ID'),
  spClientId: env('AMAZON_SP_CLIENT_ID'),
  spClientSecret: env('AMAZON_SP_CLIENT_SECRET'),
  spDraftApp: env('AMAZON_SP_DRAFT_APP', '1') === '1', // draft apps need version=beta on the consent URL
  marketplaceId: env('AMAZON_MARKETPLACE_ID', 'A21TJRUUN4KGV'), // Amazon.in
  sellerCentral: env('AMAZON_SELLER_CENTRAL', 'https://sellercentral.amazon.in'),
  spEndpoint: env('AMAZON_SP_ENDPOINT', 'https://sellingpartnerapi-eu.amazon.com'), // India is served by the EU endpoint
  lwaTokenUrl: 'https://api.amazon.com/auth/o2/token',
  // Amazon Ads API app (advertising.amazon.com > API)
  adsClientId: env('AMAZON_ADS_CLIENT_ID'),
  adsClientSecret: env('AMAZON_ADS_CLIENT_SECRET'),
  adsAuthUrl: env('AMAZON_ADS_AUTH_URL', 'https://eu.account.amazon.com/ap/oa'),
  adsTokenUrl: env('AMAZON_ADS_TOKEN_URL', 'https://api.amazon.co.uk/auth/o2/token'),
  adsEndpoint: env('AMAZON_ADS_ENDPOINT', 'https://advertising-api-eu.amazon.com'),
  adsCountry: env('AMAZON_ADS_COUNTRY', 'IN'),
}

export const flipkart = {
  // Flipkart Seller API app (Seller Hub > Developer Access / api.flipkart.net)
  clientId: env('FLIPKART_CLIENT_ID'),
  clientSecret: env('FLIPKART_CLIENT_SECRET'),
  apiBase: env('FLIPKART_API_BASE', 'https://api.flipkart.net'),
}

/** In mock mode every marketplace URL points at this server's /mock routes. */
export function base(real: string, mockPath: string) {
  return MOCK ? `${PUBLIC_URL}/mock/${mockPath}` : real
}
