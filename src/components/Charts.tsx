import { useState } from 'react'
import type { RankPoint } from '../data'

/** Tiny trend line. Rank 1 is drawn at the top, so an upward line means improvement. */
export function Sparkline({ history, days = 7 }: { history: RankPoint[]; days?: number }) {
  const pts = history.slice(-days)
  const vals = pts.map((p) => p.organic).filter((v): v is number => v != null)
  if (vals.length < 2) return <span className="text-xs text-slate-400">—</span>
  const w = 84, h = 26, pad = 3
  const min = Math.min(...vals), max = Math.max(...vals)
  const span = Math.max(1, max - min)
  const coords = pts
    .map((p, i) => (p.organic == null ? null : [pad + (i / (pts.length - 1)) * (w - pad * 2), pad + ((p.organic - min) / span) * (h - pad * 2)]))
    .filter((c): c is number[] => c != null)
  const improved = vals[vals.length - 1] <= vals[0]
  const stroke = improved ? '#16a34a' : '#dc2626'
  const [lx, ly] = coords[coords.length - 1]
  return (
    <svg width={w} height={h} aria-hidden="true">
      <polyline points={coords.map((c) => c.join(',')).join(' ')} fill="none" stroke={stroke} strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={lx} cy={ly} r="2.5" fill={stroke} />
    </svg>
  )
}

/** Full rank-history chart with organic and sponsored lines and hover read-out. */
export function RankChart({ history, hover, onHover }: { history: RankPoint[]; hover: number | null; onHover: (i: number | null) => void }) {
  const w = 560, h = 220, l = 34, r = 10, t = 12, b = 26
  const all = history.flatMap((p) => [p.organic, p.sponsored]).filter((v): v is number => v != null)
  if (!all.length) return <p className="py-12 text-center text-sm text-slate-500">No rank data yet.</p>
  const max = Math.max(10, Math.ceil(Math.max(...all) / 10) * 10)
  const x = (i: number) => l + (i / Math.max(1, history.length - 1)) * (w - l - r)
  const y = (v: number) => t + ((v - 1) / (max - 1)) * (h - t - b)
  const path = (key: 'organic' | 'sponsored') => {
    let d = '', pen = false
    history.forEach((p, i) => {
      const v = p[key]
      if (v == null) { pen = false; return }
      d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)} `
      pen = true
    })
    return d
  }
  const ticks = [1, Math.round(max / 4), Math.round(max / 2), Math.round((3 * max) / 4), max]
  const labelIdx = [0, Math.floor(history.length / 2), history.length - 1]
  const fmt = (d: string) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className="w-full"
      onMouseLeave={() => onHover(null)}
      onMouseMove={(e) => {
        const box = e.currentTarget.getBoundingClientRect()
        const px = ((e.clientX - box.left) / box.width) * w
        const i = Math.round(((px - l) / (w - l - r)) * (history.length - 1))
        onHover(Math.max(0, Math.min(history.length - 1, i)))
      }}
    >
      {ticks.map((tk) => (
        <g key={tk}>
          <line x1={l} x2={w - r} y1={y(tk)} y2={y(tk)} stroke="#e2e8f0" />
          <text x={l - 6} y={y(tk) + 4} textAnchor="end" fontSize="10" fill="#64748b">#{tk}</text>
        </g>
      ))}
      {labelIdx.map((i) => (
        <text key={i} x={x(i)} y={h - 8} textAnchor={i === 0 ? 'start' : i === history.length - 1 ? 'end' : 'middle'} fontSize="10" fill="#64748b">
          {fmt(history[i].date)}
        </text>
      ))}
      <path d={path('sponsored')} fill="none" stroke="#a855f7" strokeWidth="2" strokeDasharray="4 3" />
      <path d={path('organic')} fill="none" stroke="#f97316" strokeWidth="2.5" strokeLinejoin="round" />
      {hover != null && (
        <g>
          <line x1={x(hover)} x2={x(hover)} y1={t} y2={h - b} stroke="#94a3b8" strokeDasharray="3 3" />
          {history[hover].organic != null && <circle cx={x(hover)} cy={y(history[hover].organic!)} r="4" fill="#f97316" stroke="#fff" strokeWidth="2" />}
          {history[hover].sponsored != null && <circle cx={x(hover)} cy={y(history[hover].sponsored!)} r="4" fill="#a855f7" stroke="#fff" strokeWidth="2" />}
        </g>
      )}
    </svg>
  )
}

export type Series = { label: string; color: string; values: number[]; dashed?: boolean; area?: boolean }

/** Multi-series line/area chart with a shared hover read-out. */
export function TrendChart({ dates, series, format = (v) => String(Math.round(v)), height = 240 }: { dates: string[]; series: Series[]; format?: (v: number) => string; height?: number }) {
  const [hover, setHover] = useState<number | null>(null)
  const w = 640, h = height, l = 52, r = 10, t = 12, b = 26
  const max = Math.max(1, ...series.flatMap((s) => s.values)) * 1.08
  const x = (i: number) => l + (i / Math.max(1, dates.length - 1)) * (w - l - r)
  const y = (v: number) => h - b - (v / max) * (h - t - b)
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max)
  const fmtDate = (d: string) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
  const labelIdx = [0, Math.floor((dates.length - 1) / 3), Math.floor((2 * (dates.length - 1)) / 3), dates.length - 1]
  return (
    <div className="relative">
      <div className="mb-2 flex flex-wrap gap-4 text-xs text-slate-600">
        {series.map((s) => (
          <span key={s.label} className="flex items-center gap-1.5">
            <span className="h-0.5 w-4 rounded" style={{ background: s.color }} />
            {s.label}
            {hover != null && <b className="font-semibold text-slate-900">{format(s.values[hover])}</b>}
          </span>
        ))}
        {hover != null && <span className="ml-auto text-slate-500">{fmtDate(dates[hover])}</span>}
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full" onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const box = e.currentTarget.getBoundingClientRect()
          const px = ((e.clientX - box.left) / box.width) * w
          setHover(Math.max(0, Math.min(dates.length - 1, Math.round(((px - l) / (w - l - r)) * (dates.length - 1)))))
        }}>
        {ticks.map((tk, i) => (
          <g key={i}>
            <line x1={l} x2={w - r} y1={y(tk)} y2={y(tk)} stroke="#eef2f7" />
            <text x={l - 6} y={y(tk) + 4} textAnchor="end" fontSize="10" fill="#64748b">{format(tk)}</text>
          </g>
        ))}
        {labelIdx.map((i) => (
          <text key={i} x={x(i)} y={h - 8} fontSize="10" fill="#64748b" textAnchor={i === 0 ? 'start' : i === dates.length - 1 ? 'end' : 'middle'}>{fmtDate(dates[i])}</text>
        ))}
        {series.map((s) => {
          const d = s.values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')
          return (
            <g key={s.label}>
              {s.area && <path d={`${d} L${x(s.values.length - 1)},${y(0)} L${x(0)},${y(0)} Z`} fill={s.color} opacity="0.1" />}
              <path d={d} fill="none" stroke={s.color} strokeWidth="2" strokeDasharray={s.dashed ? '4 3' : undefined} strokeLinejoin="round" />
            </g>
          )
        })}
        {hover != null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={t} y2={h - b} stroke="#94a3b8" strokeDasharray="3 3" />
            {series.map((s) => <circle key={s.label} cx={x(hover)} cy={y(s.values[hover])} r="3.5" fill={s.color} stroke="#fff" strokeWidth="1.5" />)}
          </g>
        )}
      </svg>
    </div>
  )
}

/** Horizontal bars for ranked lists. */
export function BarList({ items, format }: { items: { label: string; value: number; sub?: string }[]; format: (v: number) => string }) {
  const max = Math.max(1, ...items.map((i) => i.value))
  return (
    <ul className="space-y-3">
      {items.map((it) => (
        <li key={it.label}>
          <div className="mb-1 flex justify-between gap-3 text-sm">
            <span className="truncate text-slate-700">{it.label}</span>
            <span className="shrink-0 font-medium text-slate-900">{format(it.value)}</span>
          </div>
          <div className="h-2 rounded-full bg-slate-100"><div className="h-full rounded-full bg-fuel-500" style={{ width: `${(it.value / max) * 100}%` }} /></div>
          {it.sub && <p className="mt-0.5 text-xs text-slate-500">{it.sub}</p>}
        </li>
      ))}
    </ul>
  )
}
