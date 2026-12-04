// Runs provider syncs, records the outcome, and schedules periodic syncs.
import { db } from './db.ts'
import { getConnection, setStatus, PROVIDERS, type Provider } from './connections.ts'
import { syncAmazonAds, syncAmazonSp } from './providers/amazon.ts'
import { sync as syncFlipkart } from './providers/flipkart.ts'
import { SYNC_EVERY_HOURS } from './config.ts'

const RUNNERS: Record<Provider, () => Promise<string>> = {
  amazon_sp: () => syncAmazonSp(60),
  amazon_ads: () => syncAmazonAds(60),
  flipkart: () => syncFlipkart(60),
}

const running = new Set<Provider>()

export async function runSync(provider: Provider) {
  if (!getConnection(provider)) throw new Error(`${provider} is not connected.`)
  if (running.has(provider)) return { ok: false, message: 'A sync is already running.' }
  running.add(provider)
  setStatus(provider, 'syncing')
  const log = db.prepare('INSERT INTO sync_log (provider, started_at) VALUES (?, ?)').run(provider, Date.now())
  try {
    const message = await RUNNERS[provider]()
    setStatus(provider, 'connected', null, true)
    db.prepare('UPDATE sync_log SET finished_at = ?, ok = 1, message = ? WHERE id = ?').run(Date.now(), message, log.lastInsertRowid)
    console.log(`[sync] ${provider}: ${message}`)
    return { ok: true, message }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    setStatus(provider, 'error', message)
    db.prepare('UPDATE sync_log SET finished_at = ?, ok = 0, message = ? WHERE id = ?').run(Date.now(), message, log.lastInsertRowid)
    console.error(`[sync] ${provider} failed: ${message}`)
    return { ok: false, message }
  } finally {
    running.delete(provider)
  }
}

export function startScheduler() {
  if (!SYNC_EVERY_HOURS) return
  setInterval(() => {
    for (const p of PROVIDERS) if (getConnection(p)) void runSync(p)
  }, SYNC_EVERY_HOURS * 3600 * 1000).unref()
}
