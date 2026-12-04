import { ArrowDownRight, ArrowUpRight } from 'lucide-react'
import type { ReactNode } from 'react'

/** KPI tile. `change` is a fraction (0.12 = +12%); `goodWhenUp` flips the colour for cost metrics. */
export function Stat({ label, value, change, goodWhenUp = true, hint, icon }: { label: string; value: string; change?: number | null; goodWhenUp?: boolean; hint?: string; icon?: ReactNode }) {
  const good = change == null ? null : change >= 0 === goodWhenUp
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between text-sm text-slate-500">
        <span>{label}</span>
        {icon}
      </div>
      <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{value}</p>
      <div className="mt-1 flex items-center gap-1.5 text-xs">
        {change != null && (
          <span className={`inline-flex items-center gap-0.5 font-medium ${good ? 'text-emerald-600' : 'text-red-600'}`}>
            {change >= 0 ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
            {Math.abs(change * 100).toFixed(1)}%
          </span>
        )}
        {hint && <span className="text-slate-500">{hint}</span>}
      </div>
    </div>
  )
}

export function Badge({ tone = 'slate', children }: { tone?: 'slate' | 'green' | 'red' | 'amber' | 'blue' | 'purple'; children: ReactNode }) {
  const tones = {
    slate: 'bg-slate-100 text-slate-700',
    green: 'bg-emerald-50 text-emerald-700',
    red: 'bg-red-50 text-red-700',
    amber: 'bg-amber-50 text-amber-800',
    blue: 'bg-sky-50 text-sky-700',
    purple: 'bg-purple-50 text-purple-700',
  }
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${tones[tone]}`}>{children}</span>
}

export function Drawer({ open, onClose, title, children, width = 'max-w-xl' }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; width?: string }) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-slate-900/40" onClick={onClose} />
      <div className={`absolute inset-y-0 right-0 flex w-full ${width} flex-col bg-white shadow-xl`}>
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div className="min-w-0">{title}</div>
          <button onClick={onClose} className="rounded-md px-2 py-1 text-slate-500 hover:bg-slate-100" aria-label="Close">✕</button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
      </div>
    </div>
  )
}

export const btn = {
  primary: 'inline-flex items-center gap-1.5 rounded-lg bg-fuel-500 px-3.5 py-2 text-sm font-medium text-white shadow-sm hover:bg-fuel-600 disabled:opacity-50',
  secondary: 'inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50',
}
export const inputAuto = 'rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-fuel-500 focus:ring-2 focus:ring-fuel-500/20'
export const input = 'w-full ' + inputAuto
export const th = 'px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500'
export const td = 'px-4 py-3'
