import { useState } from 'react'
import { Download, PackagePlus } from 'lucide-react'
import { Card, PageHeader } from '../components/Layout'
import { Badge, Stat, btn, input, td, th } from '../components/Stat'
import { SALES, downloadCsv, inLastDays, inr, num, sum } from '../business'
import { isoDay } from '../data'
import { useCatalog } from './Products'

const LEAD_TIME_DAYS = 10
const TARGET_COVER_DAYS = 45

export function Inventory() {
  const { products, edit } = useCatalog()
  const [restock, setRestock] = useState<Record<string, string>>({})

  const rows = products.map((p) => {
    const velocity = sum(SALES.filter((s) => s.fsn === p.fsn && inLastDays(s.date, 14)), (s) => s.units) / 14
    const cover = velocity ? p.stock / velocity : p.stock ? Infinity : 0
    const reorder = Math.max(0, Math.ceil(velocity * (TARGET_COVER_DAYS + LEAD_TIME_DAYS) - p.stock))
    const status = p.stock === 0 ? 'Out of stock' : cover < LEAD_TIME_DAYS ? 'Critical' : cover < 21 ? 'Low' : cover > 120 ? 'Overstock' : 'Healthy'
    return { p, velocity, cover, reorder, status }
  }).sort((a, b) => a.cover - b.cover)

  const value = sum(products, (p) => p.stock * p.cost)

  return (
    <>
      <PageHeader title="Inventory" subtitle={`Stock cover and reorder suggestions (lead time ${LEAD_TIME_DAYS} days, target ${TARGET_COVER_DAYS} days cover)`}
        actions={<button className={btn.secondary} onClick={() => downloadCsv(`reorder-plan-${isoDay(0)}.csv`, ['FSN', 'SKU', 'Product', 'Stock', 'Daily velocity', 'Days of cover', 'Suggested reorder'],
          rows.map((r) => [r.p.fsn, r.p.sku, r.p.name, r.p.stock, r.velocity.toFixed(1), Number.isFinite(r.cover) ? Math.round(r.cover) : '', r.reorder]))}><Download className="size-4" />Reorder plan</button>} />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Units in stock" value={num(sum(products, (p) => p.stock))} hint={`${products.length} SKUs`} />
        <Stat label="Inventory value" value={inr(value, true)} hint="at landed cost" />
        <Stat label="Need reorder" value={String(rows.filter((r) => ['Out of stock', 'Critical', 'Low'].includes(r.status)).length)} hint="under 21 days cover" />
        <Stat label="Overstocked" value={String(rows.filter((r) => r.status === 'Overstock').length)} hint="over 120 days cover" />
      </div>
      <Card className="mt-6 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50"><tr>
              <th className={th}>Product</th><th className={th}>Health</th><th className={`${th} text-right`}>In stock</th><th className={`${th} text-right`}>Sells / day</th>
              <th className={`${th} text-right`}>Days of cover</th><th className={`${th} text-right`}>Suggested reorder</th><th className={th}>Receive stock</th>
            </tr></thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map(({ p, velocity, cover, reorder, status }) => (
                <tr key={p.fsn}>
                  <td className={td}><p className="font-medium text-slate-900">{p.name}</p><p className="text-xs text-slate-500">{p.sku}</p></td>
                  <td className={td}><Badge tone={status === 'Healthy' ? 'green' : status === 'Low' ? 'amber' : status === 'Overstock' ? 'blue' : 'red'}>{status}</Badge></td>
                  <td className={`${td} text-right tabular-nums`}>{num(p.stock)}</td>
                  <td className={`${td} text-right tabular-nums`}>{velocity.toFixed(1)}</td>
                  <td className={`${td} text-right tabular-nums`}>
                    {Number.isFinite(cover) ? Math.round(cover) : '∞'}
                    <div className="ml-auto mt-1 h-1.5 w-20 rounded-full bg-slate-100"><div className={`h-full rounded-full ${cover < LEAD_TIME_DAYS ? 'bg-red-500' : cover < 21 ? 'bg-amber-500' : 'bg-emerald-500'}`} style={{ width: `${Math.min(100, (cover / 90) * 100)}%` }} /></div>
                  </td>
                  <td className={`${td} text-right font-medium tabular-nums`}>{reorder ? num(reorder) : '—'}</td>
                  <td className={td}>
                    <form className="flex gap-2" onSubmit={(e) => {
                      e.preventDefault()
                      const n = parseInt(restock[p.fsn] ?? '', 10)
                      if (n > 0) {
                        edit(p.fsn, { stock: p.stock + n, listingStatus: 'Active' })
                        setRestock((r) => ({ ...r, [p.fsn]: '' }))
                      }
                    }}>
                      <input type="number" min={1} placeholder={reorder ? String(reorder) : 'Qty'} value={restock[p.fsn] ?? ''} onChange={(e) => setRestock((r) => ({ ...r, [p.fsn]: e.target.value }))} className={`${input} w-24`} aria-label={`Units received for ${p.name}`} />
                      <button className={btn.secondary} aria-label="Add stock"><PackagePlus className="size-4" /></button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  )
}
