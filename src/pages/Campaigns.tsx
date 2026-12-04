import { useMemo, useState } from 'react'
import { Download, Pause, Play, Plus, Search } from 'lucide-react'
import { Card, PageHeader, Segmented } from '../components/Layout'
import { TrendChart } from '../components/Charts'
import { Badge, Drawer, Stat, btn, input, td, th } from '../components/Stat'
import { CATALOG, SEED_CAMPAIGNS, campaignDays, downloadCsv, inLastDays, inr, num, pct, sum, useStored, type Campaign } from '../business'
import { isoDay } from '../data'
import { LIVE } from '../live'

export function Campaigns() {
  const [campaigns, setCampaigns] = useStored<Campaign[]>('campaigns', SEED_CAMPAIGNS)
  const [range, setRange] = useState<7 | 14 | 30>(14)
  const [status, setStatus] = useState<'all' | Campaign['status']>('all')
  const [q, setQ] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)

  const rows = useMemo(() => campaigns
    .filter((c) => (status === 'all' || c.status === status) && c.name.toLowerCase().includes(q.toLowerCase()))
    .map((c) => {
      const d = campaignDays(c).filter((x) => inLastDays(x.date, range))
      const spend = sum(d, (x) => x.spend), sales = sum(d, (x) => x.sales), clicks = sum(d, (x) => x.clicks), imp = sum(d, (x) => x.impressions), orders = sum(d, (x) => x.orders)
      return { c, spend, sales, clicks, imp, orders, roas: spend ? sales / spend : 0, ctr: imp ? clicks / imp : 0, cvr: clicks ? orders / clicks : 0, acos: sales ? spend / sales : 0 }
    }), [campaigns, range, status, q])

  const tot = {
    spend: sum(rows, (r) => r.spend), sales: sum(rows, (r) => r.sales), clicks: sum(rows, (r) => r.clicks), imp: sum(rows, (r) => r.imp), orders: sum(rows, (r) => r.orders),
  }
  const update = (id: string, patch: Partial<Campaign>) => setCampaigns((cs) => cs.map((c) => (c.id === id ? { ...c, ...patch } : c)))
  const open = campaigns.find((c) => c.id === openId)

  return (
    <>
      <PageHeader title="Campaigns" subtitle={LIVE.live ? 'Sponsored ads performance from your connected ad accounts' : 'Manage Flipkart Ads: Product Listing, Display and Brand campaigns'}
        actions={<>
          <Segmented label="Date range" value={range} onChange={setRange} options={[{ value: 7, label: '7D' }, { value: 14, label: '14D' }, { value: 30, label: '30D' }]} />
          <button className={btn.secondary} onClick={() => downloadCsv(`campaigns-${isoDay(0)}.csv`, ['Campaign', 'Type', 'Status', 'Daily budget', 'Spend', 'Sales', 'ROAS', 'ACoS', 'Clicks', 'CTR', 'Orders'],
            rows.map((r) => [r.c.name, r.c.type, r.c.status, r.c.dailyBudget, r.spend, r.sales, r.roas.toFixed(2), pct(r.acos), r.clicks, pct(r.ctr, 2), r.orders]))}><Download className="size-4" />Export</button>
          {!LIVE.live && <button className={btn.primary} onClick={() => setCreating(true)}><Plus className="size-4" />New campaign</button>}
        </>} />
      {LIVE.live && <p className="mb-6 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600">Showing synced Amazon Ads campaigns. Budget and status changes made here are not sent to Amazon yet. Flipkart Ads needs partner API access.</p>}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Stat label="Spend" value={inr(tot.spend, true)} hint={`last ${range} days`} />
        <Stat label="Ad sales" value={inr(tot.sales, true)} />
        <Stat label="ROAS" value={`${(tot.spend ? tot.sales / tot.spend : 0).toFixed(2)}x`} hint={`ACoS ${pct(tot.sales ? tot.spend / tot.sales : 0)}`} />
        <Stat label="Clicks" value={num(tot.clicks)} hint={`CTR ${pct(tot.imp ? tot.clicks / tot.imp : 0, 2)}`} />
        <Stat label="Orders" value={num(tot.orders)} hint={`CVR ${pct(tot.clicks ? tot.orders / tot.clicks : 0, 2)}`} />
      </div>

      <Card className="mt-6 overflow-hidden">
        <div className="flex flex-wrap gap-3 border-b border-slate-100 p-4">
          <div className="relative min-w-56 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search campaigns" className={`${input} pl-9`} aria-label="Search campaigns" />
          </div>
          <Segmented label="Status" value={status} onChange={setStatus} options={[{ value: 'all', label: 'All' }, { value: 'Live', label: 'Live' }, { value: 'Paused', label: 'Paused' }, { value: 'Ended', label: 'Ended' }]} />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50"><tr>
              <th className={th}>Campaign</th><th className={th}>Status</th><th className={`${th} text-right`}>Daily budget</th><th className={`${th} text-right`}>Spend</th>
              <th className={`${th} text-right`}>Sales</th><th className={`${th} text-right`}>ROAS</th><th className={`${th} text-right`}>ACoS</th><th className={`${th} text-right`}>CTR</th><th className={`${th} text-right`}>Orders</th><th className={th} />
            </tr></thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => (
                <tr key={r.c.id} className="hover:bg-slate-50">
                  <td className={td}><button onClick={() => setOpenId(r.c.id)} className="text-left font-medium text-slate-900 hover:text-fuel-600">{r.c.name}</button><p className="text-xs text-slate-500">{r.c.type} · {r.c.bidStrategy}</p></td>
                  <td className={td}><Badge tone={r.c.status === 'Live' ? 'green' : r.c.status === 'Paused' ? 'amber' : 'slate'}>{r.c.status}</Badge></td>
                  <td className={`${td} text-right`}>
                    <input type="number" min={500} step={100} value={r.c.dailyBudget} disabled={r.c.status === 'Ended'} aria-label={`Daily budget for ${r.c.name}`}
                      onChange={(e) => update(r.c.id, { dailyBudget: Math.max(0, Number(e.target.value)) })}
                      className="w-24 rounded-md border border-transparent px-2 py-1 text-right hover:border-slate-200 focus:border-fuel-500 focus:outline-none disabled:text-slate-400" />
                  </td>
                  <td className={`${td} text-right`}>{inr(r.spend)}</td>
                  <td className={`${td} text-right`}>{inr(r.sales)}</td>
                  <td className={`${td} text-right font-medium ${r.roas >= 4 ? 'text-emerald-600' : r.roas < 2 && r.spend ? 'text-red-600' : ''}`}>{r.roas.toFixed(2)}x</td>
                  <td className={`${td} text-right`}>{pct(r.acos)}</td>
                  <td className={`${td} text-right`}>{pct(r.ctr, 2)}</td>
                  <td className={`${td} text-right`}>{num(r.orders)}</td>
                  <td className={`${td} text-right`}>
                    {r.c.status !== 'Ended' && (
                      <button onClick={() => update(r.c.id, { status: r.c.status === 'Live' ? 'Paused' : 'Live' })} className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100" aria-label={r.c.status === 'Live' ? 'Pause' : 'Resume'} title={r.c.status === 'Live' ? 'Pause' : 'Resume'}>
                        {r.c.status === 'Live' ? <Pause className="size-4" /> : <Play className="size-4" />}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {!rows.length && <tr><td colSpan={10} className="py-14 text-center text-slate-500">No campaigns found.</td></tr>}
            </tbody>
          </table>
        </div>
      </Card>

      <Drawer open={!!open} onClose={() => setOpenId(null)} width="max-w-2xl" title={open && <><h2 className="text-lg font-semibold">{open.name}</h2><p className="text-sm text-slate-500">{open.type} · started {new Date(open.startDate).toLocaleDateString('en-IN')}</p></>}>
        {open && (() => {
          const d = campaignDays(open).slice(-30)
          return (
            <div className="space-y-6">
              <TrendChart dates={d.map((x) => x.date)} format={(v) => inr(v, true)} series={[
                { label: 'Sales', color: '#0ea5e9', values: d.map((x) => x.sales), area: true },
                { label: 'Spend', color: '#f97316', values: d.map((x) => x.spend) },
              ]} />
              <div className="grid grid-cols-2 gap-4 text-sm">
                <label><span className="mb-1 block text-slate-600">Daily budget (₹)</span><input type="number" className={input} value={open.dailyBudget} onChange={(e) => update(open.id, { dailyBudget: Number(e.target.value) })} /></label>
                <label><span className="mb-1 block text-slate-600">Bid strategy</span>
                  <select className={input} value={open.bidStrategy} onChange={(e) => update(open.id, { bidStrategy: e.target.value as Campaign['bidStrategy'] })}><option>Auto</option><option>Manual CPC</option></select></label>
                <label><span className="mb-1 block text-slate-600">Max CPC (₹)</span><input type="number" step="0.1" className={input} value={open.cpc} disabled={open.bidStrategy === 'Auto'} onChange={(e) => update(open.id, { cpc: Number(e.target.value) })} /></label>
                <label><span className="mb-1 block text-slate-600">Status</span>
                  <select className={input} value={open.status} onChange={(e) => update(open.id, { status: e.target.value as Campaign['status'] })}><option>Live</option><option>Paused</option><option>Ended</option></select></label>
              </div>
              <div>
                <h3 className="mb-2 text-sm font-medium">Advertised products</h3>
                <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 text-sm">
                  {open.fsns.map((f) => { const p = CATALOG.find((x) => x.fsn === f)!; return <li key={f} className="flex justify-between px-3 py-2"><span>{p.name}</span><span className="font-mono text-xs text-slate-500">{f}</span></li> })}
                </ul>
              </div>
            </div>
          )
        })()}
      </Drawer>

      <NewCampaign open={creating} onClose={() => setCreating(false)} onCreate={(c) => setCampaigns((cs) => [c, ...cs])} />
    </>
  )
}

function NewCampaign({ open, onClose, onCreate }: { open: boolean; onClose: () => void; onCreate: (c: Campaign) => void }) {
  const [name, setName] = useState('')
  const [type, setType] = useState<Campaign['type']>('Product Listing Ads')
  const [budget, setBudget] = useState(2000)
  const [fsns, setFsns] = useState<string[]>([])
  const ok = name.trim() && fsns.length && budget >= 500
  return (
    <Drawer open={open} onClose={onClose} width="max-w-md" title={<h2 className="text-lg font-semibold">New campaign</h2>}>
      <div className="space-y-4 text-sm">
        <label className="block"><span className="mb-1 block font-medium">Name</span><input className={input} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Earbuds – Weekend Boost" /></label>
        <label className="block"><span className="mb-1 block font-medium">Type</span>
          <select className={input} value={type} onChange={(e) => setType(e.target.value as Campaign['type'])}><option>Product Listing Ads</option><option>Display Ads</option><option>Brand Ads</option></select></label>
        <label className="block"><span className="mb-1 block font-medium">Daily budget (₹)</span><input type="number" min={500} className={input} value={budget} onChange={(e) => setBudget(Number(e.target.value))} />
          {budget < 500 && <span className="text-xs text-red-600">Minimum daily budget is ₹500.</span>}</label>
        <fieldset>
          <legend className="mb-1 font-medium">Products</legend>
          <div className="space-y-1.5">
            {CATALOG.filter((p) => p.stock > 0).map((p) => (
              <label key={p.fsn} className="flex items-center gap-2"><input type="checkbox" className="accent-fuel-500" checked={fsns.includes(p.fsn)} onChange={() => setFsns((f) => (f.includes(p.fsn) ? f.filter((x) => x !== p.fsn) : [...f, p.fsn]))} />{p.name}</label>
            ))}
          </div>
        </fieldset>
        <button disabled={!ok} className={`${btn.primary} w-full justify-center`} onClick={() => {
          onCreate({ id: 'c' + Date.now(), name: name.trim(), type, fsns, status: 'Live', dailyBudget: budget, bidStrategy: 'Auto', cpc: 5, startDate: isoDay(0) })
          setName(''); setFsns([]); onClose()
        }}>Launch campaign</button>
      </div>
    </Drawer>
  )
}
