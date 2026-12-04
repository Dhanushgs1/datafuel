import { useEffect, useRef, useState } from 'react'
import { Send, Sparkles } from 'lucide-react'
import { Card, PageHeader } from '../components/Layout'
import { btn, input } from '../components/Stat'
import { CATALOG, SALES, SEED_CAMPAIGNS, campaignDays, inLastDays, inr, num, pct, sum, useStored, type Campaign } from '../business'
import { latest, rankChange, seedKeywords, type TrackedKeyword } from '../data'

type Msg = { role: 'user' | 'assistant'; text: string }

const SUGGESTIONS = [
  'How did sales do this week?',
  'Which campaigns are wasting money?',
  'What should I restock?',
  'Which keywords dropped?',
  'What is my best-selling product?',
]

// Rule-based analyst that answers from the account's own data. Swap `answer` for an LLM call when a backend exists.
function answer(q: string, campaigns: Campaign[], keywords: TrackedKeyword[]): string {
  const s = q.toLowerCase()
  if (/(sale|revenue|week|perform)/.test(s) && !/campaign|ad/.test(s)) {
    const cur = SALES.filter((x) => inLastDays(x.date, 7)), prev = SALES.filter((x) => inLastDays(x.date, 7, 7))
    const r = sum(cur, (x) => x.revenue), rp = sum(prev, (x) => x.revenue)
    const u = sum(cur, (x) => x.units)
    return `Over the last 7 days you sold ${num(u)} units for ${inr(r)} in gross sales. That is ${r >= rp ? 'up' : 'down'} ${pct(Math.abs(r - rp) / (rp || 1))} on the 7 days before (${inr(rp)}).`
  }
  if (/(campaign|ad|roas|wast|spend)/.test(s)) {
    const rows = campaigns.filter((c) => c.status === 'Live').map((c) => {
      const d = campaignDays(c).filter((x) => inLastDays(x.date, 14))
      const sp = sum(d, (x) => x.spend), sa = sum(d, (x) => x.sales)
      return { c, sp, roas: sp ? sa / sp : 0 }
    }).sort((a, b) => a.roas - b.roas)
    const bad = rows.filter((r) => r.roas < 3)
    if (!bad.length) return 'Every live campaign is above 3x ROAS over the last 14 days. Consider raising the budget on the best one: ' + rows[rows.length - 1]?.c.name + '.'
    return `Live campaigns below 3x ROAS (last 14 days):\n${bad.map((b) => `• ${b.c.name}: ${b.roas.toFixed(2)}x on ${inr(b.sp)} spend`).join('\n')}\n\nTry cutting bids or pausing low-converting keywords on these first. Your strongest campaign is ${rows[rows.length - 1].c.name} at ${rows[rows.length - 1].roas.toFixed(2)}x.`
  }
  if (/(stock|restock|inventory|reorder)/.test(s)) {
    const rows = CATALOG.map((p) => {
      const v = sum(SALES.filter((x) => x.fsn === p.fsn && inLastDays(x.date, 14)), (x) => x.units) / 14
      return { p, v, cover: v ? p.stock / v : Infinity }
    }).filter((r) => r.p.stock === 0 || r.cover < 21).sort((a, b) => a.cover - b.cover)
    if (!rows.length) return 'Every SKU has at least 3 weeks of stock. Nothing to restock urgently.'
    return `Restock these first:\n${rows.map((r) => `• ${r.p.name}: ${r.p.stock === 0 ? 'out of stock' : `${r.p.stock} left, about ${Math.round(r.cover)} days at ${r.v.toFixed(1)}/day`}`).join('\n')}`
  }
  if (/(keyword|rank|search)/.test(s)) {
    const moves = keywords.map((k) => ({ k, ch: rankChange(k.history, 'organic', 7) ?? 0 }))
    const down = moves.filter((m) => m.ch < 0).sort((a, b) => a.ch - b.ch).slice(0, 5)
    const up = moves.filter((m) => m.ch > 0).sort((a, b) => b.ch - a.ch).slice(0, 3)
    return `${down.length ? `Biggest drops this week:\n${down.map((d) => `• "${d.k.keyword}": down ${-d.ch} to #${latest(d.k.history, 'organic') ?? '—'}`).join('\n')}` : 'No keyword dropped this week.'}${up.length ? `\n\nBiggest gains:\n${up.map((d) => `• "${d.k.keyword}": up ${d.ch} to #${latest(d.k.history, 'organic')}`).join('\n')}` : ''}`
  }
  if (/(best|top|product|seller)/.test(s)) {
    const rows = CATALOG.map((p) => ({ p, r: sum(SALES.filter((x) => x.fsn === p.fsn && inLastDays(x.date, 30)), (x) => x.revenue) })).sort((a, b) => b.r - a.r)
    return `Top products by 30-day sales:\n${rows.slice(0, 3).map((r, i) => `${i + 1}. ${r.p.name}: ${inr(r.r)}`).join('\n')}`
  }
  return 'I can answer questions about sales, campaigns and ROAS, inventory and restocking, keyword ranks, and your top products. Try one of the suggestions below.'
}

export function Assistant() {
  const [campaigns] = useStored<Campaign[]>('campaigns', SEED_CAMPAIGNS)
  const [keywords] = useStored<TrackedKeyword[]>('keywords', seedKeywords)
  const [msgs, setMsgs] = useState<Msg[]>([{ role: 'assistant', text: "Hi! I'm your Datafuel analyst. Ask me anything about your Flipkart store." }])
  const [text, setText] = useState('')
  const [thinking, setThinking] = useState(false)
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: 'smooth' })
  }, [msgs, thinking])

  const ask = (q: string) => {
    if (!q.trim() || thinking) return
    setMsgs((m) => [...m, { role: 'user', text: q }])
    setText('')
    setThinking(true)
    setTimeout(() => { setMsgs((m) => [...m, { role: 'assistant', text: answer(q, campaigns, keywords) }]); setThinking(false) }, 500)
  }

  return (
    <>
      <PageHeader title="AI Assistant" subtitle="Ask questions about your store in plain English" />
      <Card className="flex h-[calc(100vh-14rem)] min-h-[420px] flex-col">
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {msgs.map((m, i) => (
            <div key={i} className={`flex gap-3 ${m.role === 'user' ? 'justify-end' : ''}`}>
              {m.role === 'assistant' && <span className="grid size-8 shrink-0 place-items-center rounded-full bg-fuel-500 text-white"><Sparkles className="size-4" /></span>}
              <p className={`max-w-[75%] whitespace-pre-line rounded-2xl px-4 py-2.5 text-sm ${m.role === 'user' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-800'}`}>{m.text}</p>
            </div>
          ))}
          {thinking && <p className="pl-11 text-sm text-slate-500">Analysing your data…</p>}
          <div ref={end} />
        </div>
        <div className="border-t border-slate-100 p-4">
          <div className="mb-3 flex flex-wrap gap-2">
            {SUGGESTIONS.map((s) => <button key={s} onClick={() => ask(s)} className="rounded-full border border-slate-200 px-3 py-1 text-xs text-slate-600 hover:border-fuel-500 hover:text-fuel-600">{s}</button>)}
          </div>
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); ask(text) }}>
            <input className={input} value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask about sales, ads, stock or keywords…" aria-label="Message" />
            <button className={btn.primary} disabled={!text.trim() || thinking} aria-label="Send"><Send className="size-4" /></button>
          </form>
        </div>
      </Card>
    </>
  )
}
