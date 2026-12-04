import { useState } from 'react'
import { Check, Plug, Trash2, UserPlus } from 'lucide-react'
import { Card, PageHeader } from '../components/Layout'
import { Badge, btn, input, inputAuto } from '../components/Stat'
import { useStored } from '../business'

const MARKETPLACES = [
  { id: 'flipkart', name: 'Flipkart', desc: 'Seller Hub orders, listings, Flipkart Ads and search ranks', color: 'bg-sky-500' },
  { id: 'amazon', name: 'Amazon India', desc: 'Seller Central sales, Sponsored Products and inventory', color: 'bg-amber-500' },
  { id: 'meesho', name: 'Meesho', desc: 'Supplier panel orders, returns and payouts', color: 'bg-pink-500' },
  { id: 'myntra', name: 'Myntra', desc: 'Partner portal sales and catalog', color: 'bg-rose-500' },
  { id: 'jiomart', name: 'JioMart', desc: 'Seller orders and listing health', color: 'bg-blue-700' },
  { id: 'shopify', name: 'Shopify', desc: 'Your own D2C store orders and products', color: 'bg-emerald-600' },
]

export function Marketplaces() {
  const [connected, setConnected] = useStored<string[]>('connected', ['flipkart'])
  const [busy, setBusy] = useState<string | null>(null)
  const toggle = (id: string) => {
    if (connected.includes(id)) { setConnected((c) => c.filter((x) => x !== id)); return }
    setBusy(id)
    setTimeout(() => { setConnected((c) => [...c, id]); setBusy(null) }, 1000)
  }
  return (
    <>
      <PageHeader title="Marketplaces" subtitle="Connect the channels you sell on. Datafuel syncs them every few hours." />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {MARKETPLACES.map((m) => {
          const on = connected.includes(m.id)
          return (
            <Card key={m.id} className="flex flex-col p-5">
              <div className="flex items-center gap-3">
                <span className={`grid size-10 place-items-center rounded-lg text-lg font-bold text-white ${m.color}`}>{m.name[0]}</span>
                <div className="flex-1"><h3 className="font-semibold">{m.name}</h3>{on ? <Badge tone="green">Connected</Badge> : <Badge>Not connected</Badge>}</div>
              </div>
              <p className="mt-3 flex-1 text-sm text-slate-500">{m.desc}</p>
              <button onClick={() => toggle(m.id)} disabled={busy === m.id} className={`${on ? btn.secondary : btn.primary} mt-4 justify-center`}>
                {busy === m.id ? 'Connecting…' : on ? <><Check className="size-4" />Disconnect</> : <><Plug className="size-4" />Connect</>}
              </button>
            </Card>
          )
        })}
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
