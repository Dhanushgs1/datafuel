import { useMemo, useState } from 'react'
import { Download, Search, Star } from 'lucide-react'
import { Card, PageHeader } from '../components/Layout'
import { TrendChart } from '../components/Charts'
import { Badge, Drawer, btn, input, inputAuto, td, th } from '../components/Stat'
import { CATALOG, SALES, downloadCsv, inLastDays, inr, num, pct, sum, useStored, type Product } from '../business'
import { isoDay } from '../data'

export type ProductEdits = Record<string, Partial<Pick<Product, 'price' | 'cost' | 'stock' | 'listingStatus'>>>

export function useCatalog() {
  const [edits, setEdits] = useStored<ProductEdits>('product-edits', {})
  const products = CATALOG.map((p) => ({ ...p, ...edits[p.fsn] }))
  const edit = (fsn: string, patch: ProductEdits[string]) => setEdits((e) => ({ ...e, [fsn]: { ...e[fsn], ...patch } }))
  return { products, edit }
}

export function Products() {
  const { products, edit } = useCatalog()
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('all')
  const [openFsn, setOpenFsn] = useState<string | null>(null)
  const cats = [...new Set(CATALOG.map((p) => p.category))]

  const rows = useMemo(() => products
    .filter((p) => (cat === 'all' || p.category === cat) && (p.name + p.fsn + p.sku).toLowerCase().includes(q.toLowerCase()))
    .map((p) => {
      const s = SALES.filter((x) => x.fsn === p.fsn && inLastDays(x.date, 30))
      return { p, units: sum(s, (x) => x.units), revenue: sum(s, (x) => x.units) * p.price }
    }), [products, q, cat])

  const open = products.find((p) => p.fsn === openFsn)

  return (
    <>
      <PageHeader title="Products" subtitle="Your Flipkart catalog with pricing, ratings and 30-day sales"
        actions={<button className={btn.secondary} onClick={() => downloadCsv(`products-${isoDay(0)}.csv`, ['FSN', 'SKU', 'Product', 'Category', 'Price', 'MRP', 'Stock', 'Rating', 'Units 30d', 'Revenue 30d'],
          rows.map((r) => [r.p.fsn, r.p.sku, r.p.name, r.p.category, r.p.price, r.p.mrp, r.p.stock, r.p.rating, r.units, r.revenue]))}><Download className="size-4" />Export</button>} />
      <Card className="overflow-hidden">
        <div className="flex flex-wrap gap-3 border-b border-slate-100 p-4">
          <div className="relative min-w-56 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, FSN or SKU" className={`${input} pl-9`} aria-label="Search products" />
          </div>
          <select className={`${inputAuto}`} value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Category">
            <option value="all">All categories</option>{cats.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50"><tr>
              <th className={th}>Product</th><th className={th}>Status</th><th className={`${th} text-right`}>Price</th><th className={`${th} text-right`}>Discount</th>
              <th className={`${th} text-right`}>Rating</th><th className={`${th} text-right`}>Stock</th><th className={`${th} text-right`}>Units (30d)</th><th className={`${th} text-right`}>Revenue (30d)</th>
            </tr></thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map(({ p, units, revenue }) => (
                <tr key={p.fsn} className="cursor-pointer hover:bg-slate-50" onClick={() => setOpenFsn(p.fsn)}>
                  <td className={td}><p className="font-medium text-slate-900">{p.name}</p><p className="text-xs text-slate-500"><span className="font-mono">{p.fsn}</span> · {p.sku} · {p.category}</p></td>
                  <td className={td}><Badge tone={p.listingStatus === 'Active' ? 'green' : p.listingStatus === 'Out of stock' ? 'red' : 'slate'}>{p.listingStatus}</Badge></td>
                  <td className={`${td} text-right`}>{inr(p.price)}<p className="text-xs text-slate-400 line-through">{inr(p.mrp)}</p></td>
                  <td className={`${td} text-right`}>{pct(1 - p.price / p.mrp, 0)}</td>
                  <td className={`${td} text-right`}><span className="inline-flex items-center gap-1">{p.rating}<Star className="size-3.5 fill-amber-400 text-amber-400" /></span><p className="text-xs text-slate-400">{num(p.reviews)}</p></td>
                  <td className={`${td} text-right ${p.stock === 0 ? 'font-medium text-red-600' : ''}`}>{num(p.stock)}</td>
                  <td className={`${td} text-right`}>{num(units)}</td>
                  <td className={`${td} text-right font-medium`}>{inr(revenue, true)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Drawer open={!!open} onClose={() => setOpenFsn(null)} width="max-w-2xl" title={open && <><h2 className="text-lg font-semibold">{open.name}</h2><p className="text-sm text-slate-500"><span className="font-mono">{open.fsn}</span> · {open.sku}</p></>}>
        {open && (() => {
          const s = SALES.filter((x) => x.fsn === open.fsn).slice(-30)
          return (
            <div className="space-y-6">
              <TrendChart dates={s.map((x) => x.date)} format={num} height={200} series={[{ label: 'Units sold', color: '#f97316', values: s.map((x) => x.units), area: true }, { label: 'Returns', color: '#ef4444', values: s.map((x) => x.returns) }]} />
              <div className="grid grid-cols-2 gap-4 text-sm">
                <label><span className="mb-1 block text-slate-600">Selling price (₹)</span><input type="number" className={input} value={open.price} onChange={(e) => edit(open.fsn, { price: Number(e.target.value) })} /></label>
                <label><span className="mb-1 block text-slate-600">Landed cost (₹){open.costEstimated && open.cost === CATALOG.find((x) => x.fsn === open.fsn)?.cost && <span className="ml-1 text-amber-700">estimated, enter yours</span>}</span><input type="number" className={input} value={open.cost} onChange={(e) => edit(open.fsn, { cost: Number(e.target.value) })} /></label>
                <label><span className="mb-1 block text-slate-600">Listing status</span>
                  <select className={input} value={open.listingStatus} onChange={(e) => edit(open.fsn, { listingStatus: e.target.value as Product['listingStatus'] })}><option>Active</option><option>Inactive</option><option>Out of stock</option></select></label>
                <div><span className="mb-1 block text-slate-600">Return rate</span><p className="py-2 font-medium">{pct(open.returnRate)}</p></div>
              </div>
              {open.price <= open.cost && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">The selling price is at or below landed cost, so every sale loses money.</p>}
            </div>
          )
        })()}
      </Drawer>
    </>
  )
}
