// Datafuel API server: marketplace OAuth, sync, and the dataset the React app reads.
import express from 'express'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { APP_URL, MOCK, PORT, PUBLIC_URL } from './config.ts'
import { consumeState, deleteConnection, getConnection, newState, PROVIDERS, type Provider } from './connections.ts'
import * as amazon from './providers/amazon.ts'
import * as flipkart from './providers/flipkart.ts'
import { mock } from './providers/mock.ts'
import { runSync, startScheduler } from './sync.ts'
import { buildDataset } from './dataset.ts'
import { db } from './db.ts'

const app = express()
app.use(express.json())

const META: Record<Provider, { label: string; configured: () => boolean; authUrl: (s: string) => string; callback: (q: Record<string, string>) => Promise<void>; covers: string }> = {
  amazon_sp: { label: 'Amazon Seller Central', configured: amazon.spConfigured, authUrl: amazon.spAuthUrl, callback: amazon.spCallback, covers: 'Orders, sales, FBA inventory' },
  amazon_ads: { label: 'Amazon Ads', configured: amazon.adsConfigured, authUrl: amazon.adsAuthUrl, callback: amazon.adsCallback, covers: 'Sponsored Products campaigns and daily performance' },
  flipkart: { label: 'Flipkart Seller Hub', configured: flipkart.configured, authUrl: flipkart.authUrl, callback: flipkart.callback, covers: 'Orders, returns, listings, price and stock' },
}
const isProvider = (p: string): p is Provider => (PROVIDERS as string[]).includes(p)

app.get('/api/health', (_req, res) => { res.json({ ok: true, mock: MOCK }) })

app.get('/api/connections', (_req, res) => {
  res.json({
    mock: MOCK,
    connections: PROVIDERS.map((p) => {
      const c = getConnection(p)
      const last = db.prepare('SELECT message, ok FROM sync_log WHERE provider = ? ORDER BY id DESC LIMIT 1').get(p) as { message: string; ok: number } | undefined
      return {
        provider: p, label: META[p].label, covers: META[p].covers, configured: META[p].configured(),
        connected: !!c, accountName: c?.accountName ?? null, status: c?.status ?? null,
        lastSyncAt: c?.lastSyncAt ?? null, lastError: c?.lastError ?? null, lastResult: last?.message ?? null,
      }
    }),
  })
})

// Step 1: send the browser to the marketplace consent page.
app.get('/api/oauth/:provider/start', (req, res) => {
  const p = req.params.provider
  if (!isProvider(p)) { res.status(404).send('Unknown marketplace'); return }
  if (!META[p].configured()) { res.redirect(`${APP_URL}/marketplaces?error=${encodeURIComponent(`${META[p].label} API keys are not set on the server yet.`)}`); return }
  res.redirect(META[p].authUrl(newState(p)))
})

// Step 2: marketplace redirects back here with a code; exchange it, store tokens, run the first sync.
app.get('/api/oauth/:provider/callback', async (req, res) => {
  const p = req.params.provider
  const q = Object.fromEntries(Object.entries(req.query).map(([k, v]) => [k, String(v)]))
  if (!isProvider(p)) { res.status(404).send('Unknown marketplace'); return }
  if (!consumeState(q.state, p)) { res.redirect(`${APP_URL}/marketplaces?error=${encodeURIComponent('The connect link expired or was tampered with. Please try again.')}`); return }
  try {
    await META[p].callback(q)
    void runSync(p)
    res.redirect(`${APP_URL}/marketplaces?connected=${p}`)
  } catch (e) {
    res.redirect(`${APP_URL}/marketplaces?error=${encodeURIComponent(e instanceof Error ? e.message : String(e))}`)
  }
})

app.post('/api/connections/:provider/sync', async (req, res) => {
  const p = req.params.provider
  if (!isProvider(p) || !getConnection(p)) { res.status(404).json({ error: 'Not connected' }); return }
  res.json(await runSync(p))
})

app.delete('/api/connections/:provider', (req, res) => {
  const p = req.params.provider
  if (!isProvider(p)) { res.status(404).json({ error: 'Unknown marketplace' }); return }
  deleteConnection(p)
  const channel = p === 'flipkart' ? 'flipkart' : 'amazon'
  // Remove synced data only when no connection for that channel remains.
  if (!PROVIDERS.some((x) => (x === 'flipkart' ? 'flipkart' : 'amazon') === channel && getConnection(x))) {
    for (const t of ['products', 'order_items', 'campaigns', 'ad_daily']) db.prepare(`DELETE FROM ${t} WHERE channel = ?`).run(channel)
  } else if (p === 'amazon_ads') {
    for (const t of ['campaigns', 'ad_daily']) db.prepare(`DELETE FROM ${t} WHERE channel = 'amazon'`).run()
  }
  res.json({ ok: true })
})

app.get('/api/dataset', (_req, res) => { res.json(buildDataset()) })

if (MOCK) app.use('/mock', mock)

// Serve the built React app in production (npm run build → dist/).
const dist = resolve('dist')
if (existsSync(dist)) {
  app.use(express.static(dist))
  app.get(/^(?!\/api|\/mock).*/, (_req, res) => { res.sendFile(resolve(dist, 'index.html')) })
}

app.listen(PORT, () => {
  console.log(`Datafuel API on ${PUBLIC_URL}${MOCK ? ' (mock marketplaces)' : ''}`)
  startScheduler()
})
