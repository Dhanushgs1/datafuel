import { useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown, Download, Plus, RefreshCw, Search, Trash2 } from 'lucide-react'
import { Card, PageHeader, Segmented } from '../components/Layout'
import { RankChart, Sparkline } from '../components/Charts'
import { Badge, Drawer, Stat, btn, input, inputAuto, td, th } from '../components/Stat'
import { useStored } from '../business'
import { LIVE } from '../live'
import { PRODUCTS, formatVolume, generateHistory, isoDay, latest, pageOf, rankChange, seedKeywords, toCsv, type TrackedKeyword } from '../data'

type SortKey = 'keyword' | 'volume' | 'organic' | 'sponsored' | 'change'
type Bucket = 'all' | 'top10' | 'page1' | 'beyond' | 'unranked'

function Change({ v }: { v: number | null }) {
  if (v == null) return <span className="text-slate-400">—</span>
  if (v === 0) return <span className="text-slate-400">0</span>
  return v > 0
    ? <span className="inline-flex items-center gap-0.5 font-medium text-emerald-600"><ArrowUp className="size-3.5" />{v}</span>
    : <span className="inline-flex items-center gap-0.5 font-medium text-red-600"><ArrowDown className="size-3.5" />{-v}</span>
}

function RankCell({ rank }: { rank: number | null }) {
  if (rank == null) return <span className="text-xs text-slate-400">Not in top 200</span>
  const tone = rank <= 10 ? 'bg-emerald-50 text-emerald-700' : rank <= 40 ? 'bg-sky-50 text-sky-700' : 'bg-slate-100 text-slate-700'
  return <span className={`inline-flex min-w-11 justify-center rounded-md px-2 py-0.5 font-semibold tabular-nums ${tone}`}>#{rank}</span>
}

export function KeywordTracker() {
  const [keywords, setKeywords] = useStored<TrackedKeyword[]>('keywords', seedKeywords)
  const [query, setQuery] = useState('')
  const [fsn, setFsn] = useState('all')
  const [bucket, setBucket] = useState<Bucket>('all')
  const [period, setPeriod] = useState<1 | 7 | 30>(7)
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'volume', dir: -1 })
  const [selected, setSelected] = useState<string[]>([])
  const [detailId, setDetailId] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [hover, setHover] = useState<number | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    const out = keywords.filter((k) => {
      if (fsn !== 'all' && k.fsn !== fsn) return false
      if (q && !k.keyword.toLowerCase().includes(q) && !k.fsn.toLowerCase().includes(q)) return false
      const o = latest(k.history, 'organic')
      if (bucket === 'top10') return o != null && o <= 10
      if (bucket === 'page1') return o != null && o <= 40
      if (bucket === 'beyond') return o != null && o > 40
      if (bucket === 'unranked') return o == null
      return true
    })
    const val = (k: TrackedKeyword): number | string => {
      switch (sort.key) {
        case 'keyword': return k.keyword
        case 'volume': return k.searchVolume
        case 'organic': return latest(k.history, 'organic') ?? 9999
        case 'sponsored': return latest(k.history, 'sponsored') ?? 9999
        case 'change': return rankChange(k.history, 'organic', period) ?? -9999
      }
    }
    return out.sort((a, b) => {
      const x = val(a), y = val(b)
      return (typeof x === 'string' ? x.localeCompare(y as string) : x - (y as number)) * sort.dir
    })
  }, [keywords, query, fsn, bucket, sort, period])

  const stats = useMemo(() => {
    const ranks = keywords.map((k) => latest(k.history, 'organic'))
    const ranked = ranks.filter((r): r is number => r != null)
    const changes = keywords.map((k) => rankChange(k.history, 'organic', period) ?? 0)
    return {
      total: keywords.length,
      avg: ranked.length ? ranked.reduce((a, b) => a + b, 0) / ranked.length : 0,
      top10: ranked.filter((r) => r <= 10).length,
      page1: ranked.filter((r) => r <= 40).length,
      up: changes.filter((c) => c > 0).length,
      down: changes.filter((c) => c < 0).length,
    }
  }, [keywords, period])

  const detail = keywords.find((k) => k.id === detailId) ?? null

  const toggleSort = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, dir: (s.dir * -1) as 1 | -1 } : { key, dir: key === 'keyword' || key === 'organic' || key === 'sponsored' ? 1 : -1 }))

  const sortTh = (k: SortKey, label: string, right = false) => (
    <th key={k} className={`${th} ${right ? 'text-right' : ''}`} aria-sort={sort.key === k ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
      <button onClick={() => toggleSort(k)} className="inline-flex items-center gap-1 uppercase hover:text-slate-900">
        {label}
        {sort.key === k ? (sort.dir === 1 ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />) : <ArrowUpDown className="size-3 opacity-40" />}
      </button>
    </th>
  )

  const removeSelected = () => {
    setKeywords((ks) => ks.filter((k) => !selected.includes(k.id)))
    setSelected([])
  }

  const refresh = () => {
    setRefreshing(true)
    setTimeout(() => {
      // Simulate today's rank check: nudge each keyword's latest rank.
      setKeywords((ks) => ks.map((k) => {
        const h = [...k.history]
        const last = h[h.length - 1]
        const jiggle = (v: number | null) => (v == null ? v : Math.max(1, v + Math.round((Math.random() - 0.55) * 4)))
        h[h.length - 1] = { ...last, date: isoDay(0), organic: jiggle(last.organic), sponsored: jiggle(last.sponsored) }
        return { ...k, history: h }
      }))
      setRefreshing(false)
    }, 900)
  }

  const exportCsv = () => {
    const url = URL.createObjectURL(new Blob([toCsv(rows)], { type: 'text/csv' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `flipkart-keyword-ranks-${isoDay(0)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const allChecked = rows.length > 0 && rows.every((r) => selected.includes(r.id))

  return (
    <>
      <PageHeader
        title="Keyword Tracker"
        subtitle="Daily organic and sponsored search rank of your listings on Flipkart"
        actions={<>
          <button onClick={refresh} className={btn.secondary} disabled={refreshing}><RefreshCw className={`size-4 ${refreshing ? 'animate-spin' : ''}`} />{refreshing ? 'Checking…' : 'Refresh ranks'}</button>
          <button onClick={exportCsv} className={btn.secondary}><Download className="size-4" />Export</button>
          <button onClick={() => setAdding(true)} className={btn.primary}><Plus className="size-4" />Add keywords</button>
        </>}
      />

      {LIVE.live && <p className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">Marketplace APIs don't report search ranks, so Datafuel needs its own daily rank checker. That service isn't built yet: <b>ranks for keywords you add are simulated</b>.</p>}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Stat label="Tracked keywords" value={String(stats.total)} hint="across all FSNs" />
        <Stat label="Average organic rank" value={stats.avg ? `#${stats.avg.toFixed(1)}` : '—'} hint="ranked keywords only" />
        <Stat label="In top 10" value={String(stats.top10)} hint={`${stats.total ? Math.round((stats.top10 / stats.total) * 100) : 0}% of keywords`} />
        <Stat label="On page 1" value={String(stats.page1)} hint="rank 1–40" />
        <Stat label={`Movement (${period === 1 ? '1d' : period + 'd'})`} value={`${stats.up} ▲  ${stats.down} ▼`} hint="improved / declined" />
      </div>

      <Card className="mt-6 overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-4">
          <div className="relative min-w-56 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter keywords or FSN" className={`${input} pl-9`} aria-label="Filter keywords" />
          </div>
          <select value={fsn} onChange={(e) => setFsn(e.target.value)} className={`${inputAuto}`} aria-label="Product">
            <option value="all">All products</option>
            {PRODUCTS.map((p) => <option key={p.fsn} value={p.fsn}>{p.product}</option>)}
          </select>
          <select value={bucket} onChange={(e) => setBucket(e.target.value as Bucket)} className={`${inputAuto}`} aria-label="Rank bucket">
            <option value="all">All ranks</option>
            <option value="top10">Top 10</option>
            <option value="page1">Page 1 (1–40)</option>
            <option value="beyond">Beyond page 1</option>
            <option value="unranked">Not ranked</option>
          </select>
          <Segmented label="Change period" value={period} onChange={setPeriod} options={[{ value: 1, label: '1D' }, { value: 7, label: '7D' }, { value: 30, label: '30D' }]} />
          {selected.length > 0 && (
            <button onClick={removeSelected} className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-100">
              <Trash2 className="size-4" />Remove {selected.length}
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50">
              <tr>
                <th className="w-10 px-4 py-3">
                  <input type="checkbox" aria-label="Select all" checked={allChecked} onChange={() => setSelected(allChecked ? [] : rows.map((r) => r.id))} className="accent-fuel-500" />
                </th>
                {sortTh("keyword", "Keyword")}
                <th className={th}>Product</th>
                {sortTh("volume", "Search vol.", true)}
                {sortTh("organic", "Organic", true)}
                {sortTh("change", "Change", true)}
                {sortTh("sponsored", "Sponsored", true)}
                <th className={`${th} text-right`}>Page</th>
                <th className={th}>7-day trend</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((k) => {
                const o = latest(k.history, 'organic')
                const s = latest(k.history, 'sponsored')
                return (
                  <tr key={k.id} className="cursor-pointer hover:bg-fuel-50/50" onClick={() => { setDetailId(k.id); setHover(null) }}>
                    <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                      <input type="checkbox" aria-label={`Select ${k.keyword}`} checked={selected.includes(k.id)} className="accent-fuel-500"
                        onChange={() => setSelected((sel) => (sel.includes(k.id) ? sel.filter((x) => x !== k.id) : [...sel, k.id]))} />
                    </td>
                    <td className={`${td} font-medium text-slate-900`}>{k.keyword}</td>
                    <td className={td}>
                      <p className="max-w-56 truncate text-slate-700">{k.product}</p>
                      <p className="font-mono text-xs text-slate-400">{k.fsn}</p>
                    </td>
                    <td className={`${td} text-right tabular-nums`}>{formatVolume(k.searchVolume)}</td>
                    <td className={`${td} text-right`}><RankCell rank={o} /></td>
                    <td className={`${td} text-right`}><Change v={rankChange(k.history, 'organic', period)} /></td>
                    <td className={`${td} text-right tabular-nums`}>{s ? <span className="font-medium text-purple-700">#{s}</span> : <span className="text-xs text-slate-400">No ads</span>}</td>
                    <td className={`${td} text-right tabular-nums text-slate-600`}>{pageOf(o) ?? '—'}</td>
                    <td className={td}><Sparkline history={k.history} /></td>
                  </tr>
                )
              })}
              {rows.length === 0 && (
                <tr><td colSpan={9} className="px-4 py-16 text-center text-slate-500">No keywords match these filters.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
          Showing {rows.length} of {keywords.length} keywords · Ranks checked daily for pincode 560001 · 40 results per Flipkart search page
        </div>
      </Card>

      <Drawer open={!!detail} onClose={() => setDetailId(null)} title={detail && <>
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Keyword</p>
        <h2 className="truncate text-lg font-semibold text-slate-900">{detail.keyword}</h2>
        <p className="truncate text-sm text-slate-500">{detail.product} · <span className="font-mono">{detail.fsn}</span></p>
      </>}>
        {detail && (() => {
          const o = latest(detail.history, 'organic')
          const s = latest(detail.history, 'sponsored')
          const best = Math.min(...detail.history.map((p) => p.organic ?? 999))
          const h = hover != null ? detail.history[hover] : null
          return (
            <div className="space-y-6">
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">Organic</p><p className="text-xl font-semibold">{o ? `#${o}` : '—'}</p><Change v={rankChange(detail.history, 'organic', 7)} /></div>
                <div className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">Sponsored</p><p className="text-xl font-semibold">{s ? `#${s}` : '—'}</p><Change v={rankChange(detail.history, 'sponsored', 7)} /></div>
                <div className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">Best (30d)</p><p className="text-xl font-semibold">{best < 999 ? `#${best}` : '—'}</p><span className="text-xs text-slate-500">organic</span></div>
              </div>
              <div>
                <div className="mb-2 flex items-center justify-between text-sm">
                  <h3 className="font-medium text-slate-900">30-day rank history</h3>
                  <div className="flex gap-3 text-xs text-slate-600">
                    <span className="flex items-center gap-1"><span className="h-0.5 w-4 bg-fuel-500" />Organic</span>
                    <span className="flex items-center gap-1"><span className="h-0.5 w-4 border-t-2 border-dashed border-purple-500" />Sponsored</span>
                  </div>
                </div>
                <RankChart history={detail.history} hover={hover} onHover={setHover} />
                <p className="mt-1 h-5 text-center text-xs text-slate-600">
                  {h ? `${new Date(h.date).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })} · Organic ${h.organic ? '#' + h.organic : '—'} · Sponsored ${h.sponsored ? '#' + h.sponsored : '—'}` : 'Hover the chart to see a day'}
                </p>
              </div>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                <div><dt className="text-slate-500">Monthly search volume</dt><dd className="font-medium">{detail.searchVolume.toLocaleString('en-IN')}</dd></div>
                <div><dt className="text-slate-500">Category</dt><dd className="font-medium">{detail.category}</dd></div>
                <div><dt className="text-slate-500">Pincode</dt><dd className="font-medium">{detail.pincode}</dd></div>
                <div><dt className="text-slate-500">Tracking since</dt><dd className="font-medium">{new Date(detail.addedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</dd></div>
                <div><dt className="text-slate-500">Result page</dt><dd className="font-medium">{pageOf(o) ? `Page ${pageOf(o)}` : 'Not ranked'}</dd></div>
                <div><dt className="text-slate-500">Status</dt><dd>{o != null && o <= 10 ? <Badge tone="green">Top 10</Badge> : o != null && o <= 40 ? <Badge tone="blue">Page 1</Badge> : <Badge>Needs work</Badge>}</dd></div>
              </dl>
              <div className="flex justify-between border-t border-slate-100 pt-4">
                <button onClick={() => { setKeywords((ks) => ks.filter((k) => k.id !== detail.id)); setDetailId(null) }}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-red-600 hover:underline"><Trash2 className="size-4" />Stop tracking</button>
                <a className="text-sm font-medium text-fuel-600 hover:underline" target="_blank" rel="noreferrer" href={`https://www.flipkart.com/search?q=${encodeURIComponent(detail.keyword)}`}>View on Flipkart ↗</a>
              </div>
            </div>
          )
        })()}
      </Drawer>

      <AddKeywords open={adding} onClose={() => setAdding(false)} existing={keywords}
        onAdd={(items) => setKeywords((ks) => [...ks, ...items])} />
    </>
  )
}

function AddKeywords({ open, onClose, onAdd, existing }: { open: boolean; onClose: () => void; onAdd: (k: TrackedKeyword[]) => void; existing: TrackedKeyword[] }) {
  const [text, setText] = useState('')
  const [fsn, setFsn] = useState(PRODUCTS[0].fsn)
  const [pincode, setPincode] = useState('560001')
  const list = [...new Set(text.split(/[\n,]/).map((s) => s.trim().toLowerCase()).filter(Boolean))]
  const dupes = list.filter((kw) => existing.some((e) => e.keyword === kw && e.fsn === fsn))
  const fresh = list.filter((kw) => !dupes.includes(kw))
  const pinOk = /^[1-9]\d{5}$/.test(pincode)

  const submit = () => {
    const p = PRODUCTS.find((x) => x.fsn === fsn)!
    onAdd(fresh.map((keyword) => ({
      id: `kw-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      keyword, fsn, product: p.product, category: p.category, pincode,
      searchVolume: 5000 + Math.round(Math.random() * 150000),
      history: generateHistory(keyword + fsn + pincode),
      addedAt: isoDay(0),
    })))
    setText('')
    onClose()
  }

  return (
    <Drawer open={open} onClose={onClose} width="max-w-md" title={<h2 className="text-lg font-semibold text-slate-900">Add keywords</h2>}>
      <div className="space-y-4">
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-slate-700">Product (FSN)</span>
          <select value={fsn} onChange={(e) => setFsn(e.target.value)} className={input}>
            {PRODUCTS.map((p) => <option key={p.fsn} value={p.fsn}>{p.product} — {p.fsn}</option>)}
          </select>
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-slate-700">Keywords</span>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={7} className={input} placeholder={'One per line or comma-separated\n\nwireless earbuds\nearbuds under 1500'} />
          <span className="mt-1 block text-xs text-slate-500">{fresh.length} new{dupes.length ? ` · ${dupes.length} already tracked for this FSN` : ''}</span>
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-slate-700">Delivery pincode</span>
          <input value={pincode} onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))} className={input} inputMode="numeric" />
          {!pinOk && <span className="mt-1 block text-xs text-red-600">Enter a valid 6-digit pincode.</span>}
        </label>
        <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">Ranks are checked once a day. New keywords show the last 30 days of rank history from the first check.</p>
        <button onClick={submit} disabled={!fresh.length || !pinOk} className={`${btn.primary} w-full justify-center`}>
          <Plus className="size-4" />Track {fresh.length || ''} keyword{fresh.length === 1 ? '' : 's'}
        </button>
      </div>
    </Drawer>
  )
}
