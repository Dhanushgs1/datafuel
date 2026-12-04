import { useMemo, useState } from 'react'
import { Download } from 'lucide-react'
import { Card, PageHeader, Segmented } from '../components/Layout'
import { Stat, btn, td, th } from '../components/Stat'
import { SALES, SEED_CAMPAIGNS, campaignDays, downloadCsv, inLastDays, inr, pct, sum, useStored, type Campaign } from '../business'
import { isoDay } from '../data'
import { useCatalog } from './Products'

export function Pnl() {
  const { products } = useCatalog()
  const [campaigns] = useStored<Campaign[]>('campaigns', SEED_CAMPAIGNS)
  const [range, setRange] = useState<7 | 30 | 60>(30)

  const rows = useMemo(() => {
    const ads = campaigns.flatMap(campaignDays).filter((a) => inLastDays(a.date, range))
    return products.map((p) => {
      const s = SALES.filter((x) => x.fsn === p.fsn && inLastDays(x.date, range))
      const units = sum(s, (x) => x.units), returns = sum(s, (x) => x.returns), net = units - returns
      const gross = units * p.price
      const returnsValue = returns * p.price
      const commission = net * p.price * (p.commissionPct / 100)
      const shipping = units * p.shippingFee + returns * p.shippingFee // reverse logistics charged again
      const cogs = net * p.cost
      // Split each campaign's spend evenly across its products.
      const adSpend = sum(campaigns.filter((c) => c.fsns.includes(p.fsn)), (c) => sum(ads.filter((a) => a.id === c.id), (a) => a.spend) / c.fsns.length)
      const gst = (net * p.price * 0.18) / 1.18 // GST included in the selling price
      const profit = gross - returnsValue - commission - shipping - cogs - adSpend - gst
      return { p, units, returns, gross, returnsValue, commission, shipping, cogs, adSpend, gst, profit }
    })
  }, [products, campaigns, range])

  const T = (k: keyof (typeof rows)[number]) => sum(rows, (r) => r[k] as number)
  const gross = T('gross'), profit = T('profit')
  const lines: [string, number][] = [
    ['Gross sales', gross], ['Returns', -T('returnsValue')], ['GST (18%)', -T('gst')], ['Flipkart commission', -T('commission')],
    ['Shipping & reverse logistics', -T('shipping')], ['Cost of goods', -T('cogs')], ['Advertising', -T('adSpend')],
  ]

  return (
    <>
      <PageHeader title="Profit & Loss" subtitle="Net profit after Flipkart fees, GST, logistics, product cost and ads"
        actions={<>
          <Segmented label="Date range" value={range} onChange={setRange} options={[{ value: 7, label: '7D' }, { value: 30, label: '30D' }, { value: 60, label: '60D' }]} />
          <button className={btn.secondary} onClick={() => downloadCsv(`pnl-${isoDay(0)}.csv`, ['Product', 'Units', 'Returns', 'Gross', 'Returns value', 'GST', 'Commission', 'Shipping', 'COGS', 'Ads', 'Net profit'],
            rows.map((r) => [r.p.name, r.units, r.returns, r.gross, r.returnsValue, Math.round(r.gst), Math.round(r.commission), r.shipping, r.cogs, Math.round(r.adSpend), Math.round(r.profit)]))}><Download className="size-4" />Export</button>
        </>} />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Gross sales" value={inr(gross, true)} />
        <Stat label="Net profit" value={inr(profit, true)} hint={`${pct(gross ? profit / gross : 0)} net margin`} />
        <Stat label="Flipkart fees" value={inr(T('commission') + T('shipping'), true)} hint={`${pct(gross ? (T('commission') + T('shipping')) / gross : 0)} of sales`} />
        <Stat label="Ad spend" value={inr(T('adSpend'), true)} hint={`TACoS ${pct(gross ? T('adSpend') / gross : 0)}`} />
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card className="p-5">
          <h2 className="mb-4 font-semibold">Where the money goes</h2>
          <ul className="space-y-3 text-sm">
            {lines.map(([label, v]) => (
              <li key={label}>
                <div className="flex justify-between"><span className="text-slate-600">{label}</span><span className={`font-medium ${v < 0 ? 'text-red-600' : ''}`}>{v < 0 ? '−' : ''}{inr(Math.abs(v))}</span></div>
                <div className="mt-1 h-1.5 rounded-full bg-slate-100"><div className={`h-full rounded-full ${v < 0 ? 'bg-red-400' : 'bg-fuel-500'}`} style={{ width: `${(Math.abs(v) / gross) * 100}%` }} /></div>
              </li>
            ))}
            <li className="flex justify-between border-t border-slate-200 pt-3 text-base font-semibold"><span>Net profit</span><span className={profit < 0 ? 'text-red-600' : 'text-emerald-600'}>{inr(profit)}</span></li>
          </ul>
        </Card>
        <Card className="overflow-hidden xl:col-span-2">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50"><tr>
                <th className={th}>Product</th><th className={`${th} text-right`}>Net units</th><th className={`${th} text-right`}>Gross</th><th className={`${th} text-right`}>Fees</th>
                <th className={`${th} text-right`}>COGS</th><th className={`${th} text-right`}>Ads</th><th className={`${th} text-right`}>Profit</th><th className={`${th} text-right`}>Margin</th>
              </tr></thead>
              <tbody className="divide-y divide-slate-100">
                {[...rows].sort((a, b) => b.profit - a.profit).map((r) => (
                  <tr key={r.p.fsn}>
                    <td className={`${td} font-medium text-slate-900`}>{r.p.name}</td>
                    <td className={`${td} text-right`}>{r.units - r.returns}</td>
                    <td className={`${td} text-right`}>{inr(r.gross, true)}</td>
                    <td className={`${td} text-right`}>{inr(r.commission + r.shipping + r.gst, true)}</td>
                    <td className={`${td} text-right`}>{inr(r.cogs, true)}</td>
                    <td className={`${td} text-right`}>{inr(r.adSpend, true)}</td>
                    <td className={`${td} text-right font-semibold ${r.profit < 0 ? 'text-red-600' : 'text-emerald-600'}`}>{inr(r.profit, true)}</td>
                    <td className={`${td} text-right`}>{r.gross ? pct(r.profit / r.gross) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="border-t border-slate-100 px-4 py-3 text-xs text-slate-500">Product costs come from the Products page. Ad spend is split evenly across each campaign's products.</p>
        </Card>
      </div>
    </>
  )
}
