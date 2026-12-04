import { useMemo, useState } from 'react'
import { AlertTriangle, IndianRupee, Megaphone, Package, RotateCcw, ShoppingCart, Target, TrendingUp } from 'lucide-react'
import { Card, PageHeader, Segmented } from '../components/Layout'
import { BarList, TrendChart } from '../components/Charts'
import { Badge, Stat, td, th } from '../components/Stat'
import { CATALOG, SALES, SEED_CAMPAIGNS, campaignDays, delta, inLastDays, inr, num, pct, sum, useStored, type Campaign } from '../business'
import { isoDay, latest, rankChange, seedKeywords, type TrackedKeyword } from '../data'
import { navigate } from '../router'
import { CHANNEL_LABEL, LIVE } from '../live'

export function Dashboard() {
  const [range, setRange] = useState<7 | 14 | 30>(30)
  const [campaigns] = useStored<Campaign[]>('campaigns', SEED_CAMPAIGNS)
  const [keywords] = useStored<TrackedKeyword[]>('keywords', seedKeywords)

  const m = useMemo(() => {
    const cur = SALES.filter((s) => inLastDays(s.date, range))
    const prev = SALES.filter((s) => inLastDays(s.date, range, range))
    const ads = campaigns.flatMap(campaignDays)
    const adCur = ads.filter((a) => inLastDays(a.date, range))
    const adPrev = ads.filter((a) => inLastDays(a.date, range, range))
    const dates = Array.from({ length: range }, (_, i) => isoDay(-(range - 1 - i)))
    const byDate = (rows: { date: string }[], f: (r: never) => number) => dates.map((d) => sum(rows.filter((r) => r.date === d) as never[], f))
    const revenue = sum(cur, (s) => s.revenue), revenuePrev = sum(prev, (s) => s.revenue)
    const orders = sum(cur, (s) => s.units), ordersPrev = sum(prev, (s) => s.units)
    const returns = sum(cur, (s) => s.returns), returnsPrev = sum(prev, (s) => s.returns)
    const spend = sum(adCur, (a) => a.spend), spendPrev = sum(adPrev, (a) => a.spend)
    const adSales = sum(adCur, (a) => a.sales), adSalesPrev = sum(adPrev, (a) => a.sales)
    const profit = sum(cur, (s) => {
      const p = CATALOG.find((x) => x.fsn === s.fsn)!
      // Same formula as the Profit & Loss page: GST is included in price, returns pay shipping twice.
      const net = s.units - s.returns
      const gst = (net * p.price * 0.18) / 1.18
      return net * (p.price - p.cost - (p.price * p.commissionPct) / 100) - (s.units + s.returns) * p.shippingFee - gst
    }) - spend
    const top = CATALOG.map((p) => ({ p, rev: sum(cur.filter((s) => s.fsn === p.fsn), (s) => s.revenue), units: sum(cur.filter((s) => s.fsn === p.fsn), (s) => s.units) }))
      .sort((a, b) => b.rev - a.rev)
    return {
      dates, revenue, revenuePrev, orders, ordersPrev, returns, returnsPrev, spend, spendPrev, adSales, adSalesPrev, profit, top,
      revSeries: byDate(cur, (s: { revenue: number }) => s.revenue),
      adSeries: byDate(adCur, (a: { sales: number }) => a.sales),
      spendSeries: byDate(adCur, (a: { spend: number }) => a.spend),
      byCampaign: campaigns.map((c) => {
        const rows = adCur.filter((a) => a.id === c.id)
        const s = sum(rows, (r) => r.spend), sales = sum(rows, (r) => r.sales)
        return { c, spend: s, sales, roas: s ? sales / s : 0 }
      }).filter((x) => x.spend > 0).sort((a, b) => b.spend - a.spend),
    }
  }, [range, campaigns])

  const roas = m.spend ? m.adSales / m.spend : 0
  const roasPrev = m.spendPrev ? m.adSalesPrev / m.spendPrev : 0
  const tacos = m.revenue ? m.spend / m.revenue : 0

  const lowStock = CATALOG.filter((p) => {
    const daily = sum(SALES.filter((s) => s.fsn === p.fsn && inLastDays(s.date, 14)), (s) => s.units) / 14
    return p.stock === 0 || (daily > 0 && p.stock / daily < 21)
  })
  const kwMovers = [...keywords].map((k) => ({ k, ch: rankChange(k.history, 'organic', 7) ?? 0 })).sort((a, b) => Math.abs(b.ch) - Math.abs(a.ch)).slice(0, 5)

  return (
    <>
      <PageHeader
        title={`${LIVE.live ? CHANNEL_LABEL[LIVE.channel] : 'Flipkart'} Dashboard`}
        subtitle={LIVE.live ? `Sales, advertising and listing health · ${LIVE.channels.map((c) => CHANNEL_LABEL[c]).join(' + ')}` : 'Sales, advertising and listing health across your Flipkart store'}
        actions={<Segmented label="Date range" value={range} onChange={setRange} options={[{ value: 7, label: '7D' }, { value: 14, label: '14D' }, { value: 30, label: '30D' }]} />}
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Gross sales" value={inr(m.revenue, true)} change={delta(m.revenue, m.revenuePrev)} hint={`vs prev ${range}d`} icon={<IndianRupee className="size-4" />} />
        <Stat label="Units ordered" value={num(m.orders)} change={delta(m.orders, m.ordersPrev)} hint={`vs prev ${range}d`} icon={<ShoppingCart className="size-4" />} />
        <Stat label="Ad spend" value={inr(m.spend, true)} change={delta(m.spend, m.spendPrev)} goodWhenUp={false} hint={`TACoS ${pct(tacos)}`} icon={<Megaphone className="size-4" />} />
        <Stat label="ROAS" value={`${roas.toFixed(2)}x`} change={delta(roas, roasPrev)} hint={`${inr(m.adSales, true)} ad sales`} icon={<Target className="size-4" />} />
        <Stat label="Est. net profit" value={inr(m.profit, true)} hint={`${pct(m.revenue ? m.profit / m.revenue : 0)} margin${CATALOG.some((p) => p.costEstimated) ? ' · estimated costs' : ''}`} icon={<TrendingUp className="size-4" />} />
        <Stat label="Returns" value={num(m.returns)} change={delta(m.returns, m.returnsPrev)} goodWhenUp={false} hint={`${pct(m.orders ? m.returns / m.orders : 0)} of units`} icon={<RotateCcw className="size-4" />} />
        <Stat label="Active listings" value={`${CATALOG.filter((p) => p.listingStatus === 'Active').length}/${CATALOG.length}`} hint={LIVE.live ? "listings live" : "live on Flipkart"} icon={<Package className="size-4" />} />
        <Stat label="Stock alerts" value={String(lowStock.length)} hint="SKUs under 21 days cover" icon={<AlertTriangle className="size-4" />} />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card className="p-5 xl:col-span-2">
          <h2 className="mb-3 font-semibold text-slate-900">Sales trend</h2>
          <TrendChart dates={m.dates} format={(v) => inr(v, true)} series={[
            { label: 'Total sales', color: '#f97316', values: m.revSeries, area: true },
            { label: 'Ad-attributed sales', color: '#0ea5e9', values: m.adSeries },
            { label: 'Ad spend', color: '#a855f7', values: m.spendSeries, dashed: true },
          ]} />
        </Card>
        <Card className="p-5">
          <h2 className="mb-4 font-semibold text-slate-900">Top products by sales</h2>
          <BarList format={(v) => inr(v, true)} items={m.top.slice(0, 6).map((t) => ({ label: t.p.name, value: t.rev, sub: `${num(t.units)} units` }))} />
        </Card>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card className="overflow-hidden xl:col-span-2">
          <div className="flex items-center justify-between px-5 pt-5">
            <h2 className="font-semibold text-slate-900">Campaign performance</h2>
            <button onClick={() => navigate('/flipkart/campaigns')} className="text-sm font-medium text-fuel-600 hover:underline">All campaigns →</button>
          </div>
          <div className="overflow-x-auto">
            <table className="mt-3 w-full text-sm">
              <thead className="border-y border-slate-100 bg-slate-50"><tr><th className={th}>Campaign</th><th className={th}>Status</th><th className={`${th} text-right`}>Spend</th><th className={`${th} text-right`}>Sales</th><th className={`${th} text-right`}>ROAS</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {m.byCampaign.map(({ c, spend, sales, roas }) => (
                  <tr key={c.id}>
                    <td className={td}><p className="font-medium text-slate-900">{c.name}</p><p className="text-xs text-slate-500">{c.type}</p></td>
                    <td className={td}><Badge tone={c.status === 'Live' ? 'green' : c.status === 'Paused' ? 'amber' : 'slate'}>{c.status}</Badge></td>
                    <td className={`${td} text-right`}>{inr(spend)}</td>
                    <td className={`${td} text-right`}>{inr(sales)}</td>
                    <td className={`${td} text-right font-medium ${roas >= 4 ? 'text-emerald-600' : roas < 2 ? 'text-red-600' : 'text-slate-900'}`}>{roas.toFixed(2)}x</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        <div className="space-y-6">
          <Card className="p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-semibold text-slate-900">Keyword movers (7d)</h2>
              <button onClick={() => navigate('/flipkart/keyword-tracker')} className="text-sm font-medium text-fuel-600 hover:underline">Tracker →</button>
            </div>
            {!kwMovers.length && <p className="py-2 text-sm text-slate-500">No keywords tracked yet. Add keywords in the tracker.</p>}
            <ul className="divide-y divide-slate-100 text-sm">
              {kwMovers.map(({ k, ch }) => (
                <li key={k.id} className="flex items-center justify-between py-2">
                  <span className="truncate text-slate-700">{k.keyword}</span>
                  <span className="flex items-center gap-2">
                    <span className="text-slate-500">#{latest(k.history, 'organic') ?? '—'}</span>
                    <span className={`w-10 text-right font-medium ${ch > 0 ? 'text-emerald-600' : ch < 0 ? 'text-red-600' : 'text-slate-400'}`}>{ch > 0 ? `▲${ch}` : ch < 0 ? `▼${-ch}` : '–'}</span>
                  </span>
                </li>
              ))}
            </ul>
          </Card>
          <Card className="p-5">
            <h2 className="mb-3 font-semibold text-slate-900">Alerts</h2>
            <ul className="space-y-2 text-sm">
              {lowStock.map((p) => (
                <li key={p.fsn} className="flex gap-2 rounded-lg bg-amber-50 p-2.5 text-amber-900">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                  <span><b>{p.name}</b> — {p.stock === 0 ? 'out of stock, listing hidden' : `only ${p.stock} units left`}</span>
                </li>
              ))}
              {m.byCampaign.filter((x) => x.roas < 2).map((x) => (
                <li key={x.c.id} className="flex gap-2 rounded-lg bg-red-50 p-2.5 text-red-900">
                  <Megaphone className="mt-0.5 size-4 shrink-0" />
                  <span><b>{x.c.name}</b> is running at {x.roas.toFixed(2)}x ROAS</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </>
  )
}
