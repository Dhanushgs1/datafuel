// SQLite storage (Node's built-in node:sqlite). Swap for Postgres/Supabase in production.
import { DatabaseSync } from 'node:sqlite'
import { DB_PATH } from './config.ts'

export const db = new DatabaseSync(DB_PATH)
db.exec(`
PRAGMA journal_mode = WAL;

-- One row per connected marketplace API (amazon_sp, amazon_ads, flipkart).
CREATE TABLE IF NOT EXISTS connections (
  provider TEXT PRIMARY KEY,
  account_id TEXT,
  account_name TEXT,
  refresh_token TEXT,        -- encrypted
  access_token TEXT,         -- encrypted
  access_expires_at INTEGER, -- epoch ms
  extra TEXT,                -- JSON (e.g. ads profile id)
  status TEXT NOT NULL DEFAULT 'connected', -- connected | syncing | error
  last_sync_at INTEGER,
  last_error TEXT,
  connected_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS oauth_states (
  state TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

-- Catalog, keyed by channel + marketplace product id (ASIN or FSN).
CREATE TABLE IF NOT EXISTS products (
  channel TEXT NOT NULL,
  product_id TEXT NOT NULL,
  sku TEXT,
  name TEXT,
  category TEXT,
  price REAL,
  mrp REAL,
  stock INTEGER,
  status TEXT,
  updated_at INTEGER,
  PRIMARY KEY (channel, product_id)
);

-- Order lines, so daily sales can be rebuilt at any time.
CREATE TABLE IF NOT EXISTS order_items (
  channel TEXT NOT NULL,
  order_id TEXT NOT NULL,
  line_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  sku TEXT,
  order_date TEXT NOT NULL,  -- YYYY-MM-DD
  quantity INTEGER NOT NULL,
  revenue REAL NOT NULL,
  status TEXT,
  returned INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (channel, order_id, line_id)
);

CREATE TABLE IF NOT EXISTS campaigns (
  channel TEXT NOT NULL,
  campaign_id TEXT NOT NULL,
  name TEXT,
  type TEXT,
  status TEXT,
  daily_budget REAL,
  bid_strategy TEXT,
  start_date TEXT,
  PRIMARY KEY (channel, campaign_id)
);

CREATE TABLE IF NOT EXISTS ad_daily (
  channel TEXT NOT NULL,
  campaign_id TEXT NOT NULL,
  date TEXT NOT NULL,
  impressions INTEGER, clicks INTEGER, spend REAL, orders INTEGER, sales REAL,
  PRIMARY KEY (channel, campaign_id, date)
);

CREATE TABLE IF NOT EXISTS sync_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  provider TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  finished_at INTEGER,
  ok INTEGER,
  message TEXT
);
`)

export type Row = Record<string, unknown>

export function tx<T>(fn: () => T): T {
  db.exec('BEGIN')
  try {
    const r = fn()
    db.exec('COMMIT')
    return r
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}
