import { useState } from 'react'
import { BarChart3, CalendarClock, Download, FileSpreadsheet, Megaphone, Package, Search } from 'lucide-react'
import { Card, PageHeader } from '../components/Layout'
import { Badge, btn, input, inputAuto } from '../components/Stat'
import { CATALOG, SALES, SEED_CAMPAIGNS, campaignDays, downloadCsv, inLastDays, useStored, type Campaign } from '../business'
import { isoDay, latest, seedKeywords, type TrackedKeyword } from '../data'

type Schedule = { id: string; report: string; frequency: 'Daily' | 'Weekly' | 'Monthly'; email: string }

export function Reports() {
  const [days, setDays] = useState(30)
  const [campaigns] = useStored<Campaign[]>('campaigns', SEED_CAMPAIGNS)
  const [keywords] = useStored<TrackedKeyword[]>('keywords', seedKeywords)
  const [schedules, setSchedules] = useStored<Schedule[]>('schedules', [{ id: 's1', report: 'Daily sales by product', frequency: 'Daily', email: 'team@example.com' }])
  const [form, setForm] = useState<Omit<Schedule, 'id'>>({ report: 'Daily sales by product', frequency: 'Weekly', email: '' })

  const name = (fsn: string) => CATALOG.find((p) => p.fsn === fsn)?.name ?? fsn
  const reports = [
    { title: 'Daily sales by product', icon: BarChart3, desc: 'Units, revenue and returns per FSN per day.',
      run: () => downloadCsv(`sales-${isoDay(0)}.csv`, ['Date', 'FSN', 'Product', 'Units', 'Revenue', 'Returns'], SALES.filter((s) => inLastDays(s.date, days)).map((s) => [s.date, s.fsn, name(s.fsn), s.units, s.revenue, s.returns])) },
    { title: 'Campaign daily performance', icon: Megaphone, desc: 'Spend, impressions, clicks, orders and sales per campaign per day.',
      run: () => downloadCsv(`ads-${isoDay(0)}.csv`, ['Date', 'Campaign', 'Spend', 'Impressions', 'Clicks', 'Orders', 'Sales'],
        campaigns.flatMap((c) => campaignDays(c).filter((d) => inLastDays(d.date, days) && d.spend).map((d) => [d.date, c.name, d.spend, d.impressions, d.clicks, d.orders, d.sales]))) },
    { title: 'Keyword rank history', icon: Search, desc: 'Daily organic and sponsored rank for every tracked keyword.',
      run: () => downloadCsv(`keyword-history-${isoDay(0)}.csv`, ['Date', 'Keyword', 'FSN', 'Organic rank', 'Sponsored rank'],
        keywords.flatMap((k) => k.history.filter((h) => inLastDays(h.date, days)).map((h) => [h.date, k.keyword, k.fsn, h.organic, h.sponsored]))) },
    { title: 'Catalog snapshot', icon: Package, desc: 'Current price, MRP, stock, rating and listing status.',
      run: () => downloadCsv(`catalog-${isoDay(0)}.csv`, ['FSN', 'SKU', 'Product', 'Price', 'MRP', 'Stock', 'Rating', 'Status'], CATALOG.map((p) => [p.fsn, p.sku, p.name, p.price, p.mrp, p.stock, p.rating, p.listingStatus])) },
    { title: 'Keyword rank summary', icon: FileSpreadsheet, desc: "Today's rank for each keyword, one row per keyword.",
      run: () => downloadCsv(`keyword-summary-${isoDay(0)}.csv`, ['Keyword', 'FSN', 'Organic', 'Sponsored'], keywords.map((k) => [k.keyword, k.fsn, latest(k.history, 'organic'), latest(k.history, 'sponsored')])) },
  ]
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)

  return (
    <>
      <PageHeader title="Reports" subtitle="Download raw data or schedule reports to your inbox"
        actions={<label className="flex items-center gap-2 text-sm text-slate-600">Period
          <select className={`${inputAuto}`} value={days} onChange={(e) => setDays(Number(e.target.value))}><option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={60}>Last 60 days</option></select>
        </label>} />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {reports.map((r) => (
          <Card key={r.title} className="flex flex-col p-5">
            <span className="grid size-10 place-items-center rounded-lg bg-fuel-50 text-fuel-600"><r.icon className="size-5" /></span>
            <h3 className="mt-3 font-semibold text-slate-900">{r.title}</h3>
            <p className="mt-1 flex-1 text-sm text-slate-500">{r.desc}</p>
            <button onClick={r.run} className={`${btn.secondary} mt-4 justify-center`}><Download className="size-4" />Download CSV</button>
          </Card>
        ))}
      </div>
      <Card className="mt-6 p-5">
        <h2 className="flex items-center gap-2 font-semibold"><CalendarClock className="size-5 text-fuel-600" />Scheduled reports</h2>
        <form className="mt-4 grid gap-3 md:grid-cols-[1fr_auto_1fr_auto]" onSubmit={(e) => { e.preventDefault(); if (emailOk) { setSchedules((s) => [...s, { ...form, id: 's' + Date.now() }]); setForm({ ...form, email: '' }) } }}>
          <select className={input} value={form.report} onChange={(e) => setForm({ ...form, report: e.target.value })} aria-label="Report">{reports.map((r) => <option key={r.title}>{r.title}</option>)}</select>
          <select className={input} value={form.frequency} onChange={(e) => setForm({ ...form, frequency: e.target.value as Schedule['frequency'] })} aria-label="Frequency"><option>Daily</option><option>Weekly</option><option>Monthly</option></select>
          <input className={input} type="email" placeholder="Send to email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} aria-label="Email" />
          <button className={btn.primary} disabled={!emailOk}>Schedule</button>
        </form>
        <ul className="mt-4 divide-y divide-slate-100 text-sm">
          {schedules.map((s) => (
            <li key={s.id} className="flex items-center justify-between py-2.5">
              <span><b className="font-medium">{s.report}</b> <Badge tone="blue">{s.frequency}</Badge> <span className="text-slate-500">→ {s.email}</span></span>
              <button className="text-sm text-red-600 hover:underline" onClick={() => setSchedules((x) => x.filter((y) => y.id !== s.id))}>Remove</button>
            </li>
          ))}
          {!schedules.length && <li className="py-3 text-slate-500">No scheduled reports.</li>}
        </ul>
      </Card>
    </>
  )
}
