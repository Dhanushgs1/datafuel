import { useEffect, useState } from 'react'
import { Check, Plug, RefreshCw, Trash2, UserPlus } from 'lucide-react'
import { Card, PageHeader, ago } from '../components/Layout'
import { LIVE } from '../live'
import { Badge, btn, input, inputAuto } from '../components/Stat'
import { useStored } from '../business'

type Conn = {
  provider: 'amazon_sp' | 'amazon_ads' | 'flipkart'
  label: string
  covers: string
  configured: boolean
  connected: boolean
  accountName: string | null
  status: string | null
  lastSyncAt: number | null
  lastError: string | null
  lastResult: string | null
}

const LOOK: Record<Conn['provider'], { color: string; letter: string }> = {
  amazon_sp: { color: 'bg-amber-500', letter: 'a' },
  amazon_ads: { color: 'bg-slate-900', letter: 'a' },
  flipkart: { color: 'bg-sky-500', letter: 'F' },
}

const SOON = [
  { name: 'Flipkart Ads', desc: 'No public API: Flipkart opens it to approved ad-tech partners only. Apply for partner access to enable.' },
  { name: 'Meesho', desc: 'Supplier panel orders, returns and payouts' },
  { name: 'Myntra', desc: 'Partner portal sales and catalog' },
  { name: 'Shopify', desc: 'Your own D2C store orders and products' },
]

export function Marketplaces() {
  const [conns, setConns] = useState<Conn[] | null>(null)
  const [mock, setMock] = useState(false)
  const [apiDown, setApiDown] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const params = new URLSearchParams(window.location.search)
  const [notice, setNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(
    params.get('error') ? { tone: 'err', text: params.get('error')! } : params.get('connected') ? { tone: 'ok', text: 'Connected. The first sync has started and takes a minute or two.' } : null,
  )

  const load = async () => {
    try {
      const r = await fetch('/api/connections')
      if (!r.ok || !r.headers.get('content-type')?.includes('json')) throw new Error()
      const j = await r.json()
      setConns(j.connections)
      setMock(j.mock)
      setApiDown(false)
    } catch {
      setApiDown(true)
    }
  }

  useEffect(() => {
    if (params.has('error') || params.has('connected')) window.history.replaceState({}, '', '/marketplaces')
    void load()
  }, [])
  // Poll while a sync is running.
  useEffect(() => {
    if (!conns?.some((c) => c.status === 'syncing')) return
    const t = setTimeout(load, 2000)
    return () => clearTimeout(t)
  }, [conns])

  const sync = async (p: string) => {
    setBusy(p)
    const r = await fetch(`/api/connections/${p}/sync`, { method: 'POST' }).then((x) => x.json())
    setBusy(null)
    setNotice(r.ok ? { tone: 'ok', text: `Synced: ${r.message}. Reload to see the new data.` } : { tone: 'err', text: r.message })
    void load()
  }
  const disconnect = async (c: Conn) => {
    if (!confirm(`Disconnect ${c.label}? Its synced data will be removed from Datafuel.`)) return
    await fetch(`/api/connections/${c.provider}`, { method: 'DELETE' })
    void load()
  }

  return (
    <>
      <PageHeader title="Marketplaces" subtitle="Connect the channels you sell on. Datafuel syncs them automatically every few hours."
        actions={LIVE.live || conns?.some((c) => c.lastSyncAt) ? <button className={btn.secondary} onClick={() => window.location.assign('/flipkart/dashboard')}>Open dashboard</button> : undefined} />

      {notice && (
        <div className={`mb-6 flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${notice.tone === 'ok' ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-red-200 bg-red-50 text-red-900'}`}>
          <span>{notice.text}</span><button onClick={() => setNotice(null)} aria-label="Dismiss">✕</button>
        </div>
      )}
      {mock && <div className="mb-6 rounded-xl border border-fuel-500/30 bg-fuel-50 px-4 py-3 text-sm text-fuel-700"><b>Test mode:</b> the server is using simulated Amazon and Flipkart APIs (MOCK_MARKETPLACES=1). Connecting works end to end with fake data.</div>}
      {apiDown && (
        <Card className="mb-6 p-5 text-sm">
          <h2 className="font-semibold text-slate-900">The Datafuel API server isn't running</h2>
          <p className="mt-1 text-slate-600">Connecting a marketplace needs the backend. Start it with <code className="rounded bg-slate-100 px-1.5 py-0.5">npm run server</code> (or <code className="rounded bg-slate-100 px-1.5 py-0.5">npm run server:mock</code> to test without API keys), then reload this page.</p>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {(conns ?? []).map((c) => (
          <Card key={c.provider} className="flex flex-col p-5">
            <div className="flex items-center gap-3">
              <span className={`grid size-10 place-items-center rounded-lg text-lg font-bold text-white ${LOOK[c.provider].color}`}>{LOOK[c.provider].letter}</span>
              <div className="min-w-0 flex-1">
                <h3 className="font-semibold">{c.label}</h3>
                {!c.connected ? <Badge>Not connected</Badge> : c.status === 'syncing' ? <Badge tone="blue">Syncing…</Badge> : c.status === 'error' ? <Badge tone="red">Sync failed</Badge> : <Badge tone="green">Connected</Badge>}
              </div>
            </div>
            <p className="mt-3 text-sm text-slate-500">{c.covers}</p>
            {c.connected && (
              <dl className="mt-3 space-y-1 text-xs text-slate-600">
                <div><dt className="inline text-slate-400">Account: </dt><dd className="inline">{c.accountName}</dd></div>
                <div><dt className="inline text-slate-400">Last sync: </dt><dd className="inline">{ago(c.lastSyncAt)}</dd></div>
                {c.lastResult && c.status !== 'error' && <div className="text-slate-400">{c.lastResult}</div>}
              </dl>
            )}
            {c.lastError && <p className="mt-3 rounded-lg bg-red-50 p-2.5 text-xs text-red-800">{c.lastError}</p>}
            {!c.configured && !c.connected && <p className="mt-3 rounded-lg bg-slate-50 p-2.5 text-xs text-slate-600">API keys for this marketplace aren't set on the server yet (see .env.example).</p>}
            <div className="mt-auto flex gap-2 pt-4">
              {c.connected ? (
                <>
                  <button onClick={() => sync(c.provider)} disabled={busy === c.provider || c.status === 'syncing'} className={`${btn.primary} flex-1 justify-center`}>
                    <RefreshCw className={`size-4 ${busy === c.provider || c.status === 'syncing' ? 'animate-spin' : ''}`} />Sync now
                  </button>
                  <button onClick={() => disconnect(c)} className={btn.secondary}>Disconnect</button>
                </>
              ) : (
                <a href={`/api/oauth/${c.provider}/start`} aria-disabled={!c.configured}
                  className={`${btn.primary} flex-1 justify-center ${c.configured ? '' : 'pointer-events-none opacity-50'}`}><Plug className="size-4" />Connect</a>
              )}
            </div>
          </Card>
        ))}
        {SOON.map((m) => (
          <Card key={m.name} className="flex flex-col p-5 opacity-75">
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-lg bg-slate-200 text-lg font-bold text-slate-500">{m.name[0]}</span>
              <div className="flex-1"><h3 className="font-semibold">{m.name}</h3><Badge>Coming soon</Badge></div>
            </div>
            <p className="mt-3 text-sm text-slate-500">{m.desc}</p>
          </Card>
        ))}
      </div>
    </>
  )
}

type Member = { email: string; role: 'Owner' | 'Admin' | 'Analyst' | 'Viewer' }

export function SettingsPage() {
  const [profile, setProfile] = useStored('profile', { business: 'Nova Electronics', gstin: '29ABCDE1234F1Z5', pincode: '560001', currency: 'INR' })
  const [alerts, setAlerts] = useStored('alerts', { rankDrop: true, lowStock: true, roas: true, dailyDigest: false, roasFloor: 3, rankDropBy: 5 })
  const [team, setTeam] = useStored<Member[]>('team', [{ email: 'owner@novaelectronics.in', role: 'Owner' }])
  const [invite, setInvite] = useState<Member>({ email: '', role: 'Analyst' })
  const [saved, setSaved] = useState(false)
  const gstOk = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(profile.gstin)

  const toggle = (k: 'rankDrop' | 'lowStock' | 'roas' | 'dailyDigest', label: string) => (
    <label key={k} className="flex cursor-pointer items-center justify-between py-2.5 text-sm">
      <span>{label}</span>
      <button type="button" role="switch" aria-checked={alerts[k]} onClick={() => setAlerts({ ...alerts, [k]: !alerts[k] })}
        className={`relative h-6 w-11 rounded-full transition ${alerts[k] ? 'bg-fuel-500' : 'bg-slate-300'}`}>
        <span className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-all ${alerts[k] ? 'left-5.5' : 'left-0.5'}`} />
      </button>
    </label>
  )

  return (
    <>
      <PageHeader title="Settings" subtitle="Business profile, alerts and team access" />
      <div className="grid gap-6 xl:grid-cols-2">
        <Card className="p-5">
          <h2 className="mb-4 font-semibold">Business profile</h2>
          <form className="grid gap-4 text-sm sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); setSaved(true); setTimeout(() => setSaved(false), 1500) }}>
            <label><span className="mb-1 block text-slate-600">Business name</span><input className={input} value={profile.business} onChange={(e) => setProfile({ ...profile, business: e.target.value })} /></label>
            <label><span className="mb-1 block text-slate-600">GSTIN</span><input className={input} value={profile.gstin} onChange={(e) => setProfile({ ...profile, gstin: e.target.value.toUpperCase() })} />
              {!gstOk && <span className="text-xs text-red-600">Not a valid 15-character GSTIN.</span>}</label>
            <label><span className="mb-1 block text-slate-600">Default rank pincode</span><input className={input} value={profile.pincode} inputMode="numeric" onChange={(e) => setProfile({ ...profile, pincode: e.target.value.replace(/\D/g, '').slice(0, 6) })} /></label>
            <label><span className="mb-1 block text-slate-600">Currency</span><select className={input} value={profile.currency} onChange={(e) => setProfile({ ...profile, currency: e.target.value })}><option>INR</option></select></label>
            <div className="sm:col-span-2"><button className={btn.primary} disabled={!gstOk}>{saved ? <><Check className="size-4" />Saved</> : 'Save profile'}</button></div>
          </form>
        </Card>
        <Card className="p-5">
          <h2 className="mb-2 font-semibold">Alerts</h2>
          <div className="divide-y divide-slate-100">
            {toggle("rankDrop", "Keyword rank drops")}
            {toggle("lowStock", "Low stock (under 21 days cover)")}
            {toggle("roas", "Campaign ROAS below floor")}
            {toggle("dailyDigest", "Daily email digest")}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-4 text-sm">
            <label><span className="mb-1 block text-slate-600">ROAS floor</span><input type="number" step="0.5" className={input} value={alerts.roasFloor} onChange={(e) => setAlerts({ ...alerts, roasFloor: Number(e.target.value) })} /></label>
            <label><span className="mb-1 block text-slate-600">Alert when rank drops by</span><input type="number" className={input} value={alerts.rankDropBy} onChange={(e) => setAlerts({ ...alerts, rankDropBy: Number(e.target.value) })} /></label>
          </div>
        </Card>
        <Card className="p-5 xl:col-span-2">
          <h2 className="mb-4 font-semibold">Team</h2>
          <form className="flex flex-wrap gap-2" onSubmit={(e) => {
            e.preventDefault()
            if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(invite.email) && !team.some((t) => t.email === invite.email)) { setTeam([...team, invite]); setInvite({ ...invite, email: '' }) }
          }}>
            <input className={`${input} min-w-60 flex-1`} type="email" placeholder="colleague@company.com" value={invite.email} onChange={(e) => setInvite({ ...invite, email: e.target.value })} aria-label="Invite email" />
            <select className={`${inputAuto}`} value={invite.role} onChange={(e) => setInvite({ ...invite, role: e.target.value as Member['role'] })} aria-label="Role"><option>Admin</option><option>Analyst</option><option>Viewer</option></select>
            <button className={btn.primary}><UserPlus className="size-4" />Invite</button>
          </form>
          <ul className="mt-4 divide-y divide-slate-100 text-sm">
            {team.map((m) => (
              <li key={m.email} className="flex items-center justify-between py-2.5">
                <span>{m.email} <Badge tone={m.role === 'Owner' ? 'purple' : 'slate'}>{m.role}</Badge></span>
                {m.role !== 'Owner' && <button aria-label={`Remove ${m.email}`} className="text-slate-400 hover:text-red-600" onClick={() => setTeam(team.filter((t) => t.email !== m.email))}><Trash2 className="size-4" /></button>}
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  )
}
