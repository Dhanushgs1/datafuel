import { useState, type ReactNode } from 'react'
import {
  BarChart3, Bell, Boxes, ChevronDown, Gauge, IndianRupee, LayoutDashboard, Megaphone, Menu, Package, Search, Settings, ShoppingBag, Sparkles, Store, X, Zap,
} from 'lucide-react'
import { navigate } from '../router'

type NavItem = { label: string; path: string; icon: typeof Gauge; badge?: string }

export const NAV: { group: string; items: NavItem[] }[] = [
  {
    group: 'Flipkart',
    items: [
      { label: 'Dashboard', path: '/flipkart/dashboard', icon: LayoutDashboard },
      { label: 'Keyword Tracker', path: '/flipkart/keyword-tracker', icon: Search },
      { label: 'Campaigns', path: '/flipkart/campaigns', icon: Megaphone },
      { label: 'Products', path: '/flipkart/products', icon: Package },
      { label: 'Inventory', path: '/flipkart/inventory', icon: Boxes },
      { label: 'Profit & Loss', path: '/flipkart/pnl', icon: IndianRupee },
    ],
  },
  {
    group: 'Insights',
    items: [
      { label: 'Reports', path: '/reports', icon: BarChart3 },
      { label: 'AI Assistant', path: '/assistant', icon: Sparkles, badge: 'New' },
    ],
  },
  {
    group: 'Workspace',
    items: [
      { label: 'Marketplaces', path: '/marketplaces', icon: Store },
      { label: 'Settings', path: '/settings', icon: Settings },
    ],
  },
]

function Logo() {
  return (
    <button onClick={() => navigate('/flipkart/dashboard')} className="flex items-center gap-2.5 px-5 py-5 text-left">
      <span className="grid size-8 place-items-center rounded-lg bg-fuel-500 text-white shadow-sm shadow-fuel-500/40">
        <Zap className="size-4.5" fill="currentColor" />
      </span>
      <span className="text-lg font-semibold tracking-tight text-white">datafuel</span>
    </button>
  )
}

function Sidebar({ path, onNavigate }: { path: string; onNavigate: () => void }) {
  return (
    <nav className="flex h-full flex-col bg-slate-900">
      <Logo />
      <div className="mx-4 mb-4 flex items-center gap-2 rounded-lg bg-slate-800 px-3 py-2 text-sm">
        <ShoppingBag className="size-4 text-sky-400" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium text-slate-100">Nova Electronics</p>
          <p className="text-xs text-slate-400">Flipkart · Seller ID FK-28813</p>
        </div>
        <ChevronDown className="size-4 text-slate-500" />
      </div>
      <div className="flex-1 space-y-6 overflow-y-auto px-3 pb-6">
        {NAV.map((g) => (
          <div key={g.group}>
            <p className="px-2 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{g.group}</p>
            <ul className="space-y-0.5">
              {g.items.map((it) => {
                const active = path === it.path || (path === '/' && it.path === '/flipkart/dashboard')
                return (
                  <li key={it.path}>
                    <a
                      href={it.path}
                      onClick={(e) => { e.preventDefault(); navigate(it.path); onNavigate() }}
                      className={`flex items-center gap-3 rounded-md px-2.5 py-2 text-sm transition ${active ? 'bg-fuel-500/15 font-medium text-fuel-500' : 'text-slate-300 hover:bg-slate-800 hover:text-white'}`}
                      aria-current={active ? 'page' : undefined}
                    >
                      <it.icon className="size-4.5 shrink-0" />
                      <span className="flex-1">{it.label}</span>
                      {it.badge && <span className="rounded bg-fuel-500 px-1.5 py-0.5 text-[10px] font-semibold text-white">{it.badge}</span>}
                    </a>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-slate-800 p-4 text-xs text-slate-400">
        <p className="font-medium text-slate-200">Growth plan</p>
        <p className="mt-0.5">14 of 500 keywords tracked</p>
        <div className="mt-2 h-1.5 rounded-full bg-slate-800"><div className="h-full w-[3%] rounded-full bg-fuel-500" /></div>
      </div>
    </nav>
  )
}

export function Layout({ path, children }: { path: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="flex min-h-full">
      <aside className="fixed inset-y-0 left-0 hidden w-64 lg:block">
        <Sidebar path={path} onNavigate={() => {}} />
      </aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/50" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-64">
            <button onClick={() => setOpen(false)} className="absolute right-3 top-5 text-slate-400" aria-label="Close menu"><X className="size-5" /></button>
            <Sidebar path={path} onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur sm:px-6">
          <button onClick={() => setOpen(true)} className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden" aria-label="Open menu"><Menu className="size-5" /></button>
          <div className="relative hidden max-w-md flex-1 sm:block">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <input placeholder="Search products, FSNs, keywords…" className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm outline-none focus:border-fuel-500 focus:bg-white focus:ring-2 focus:ring-fuel-500/20" />
          </div>
          <div className="ml-auto flex items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 md:flex">
              <span className="size-1.5 rounded-full bg-emerald-500" /> Synced 12 min ago
            </span>
            <button className="relative rounded-md p-2 text-slate-600 hover:bg-slate-100" aria-label="Notifications">
              <Bell className="size-5" />
              <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-fuel-500" />
            </button>
            <span className="grid size-8 place-items-center rounded-full bg-slate-900 text-xs font-semibold text-white">NE</span>
          </div>
        </header>
        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  )
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-xl border border-slate-200 bg-white shadow-sm ${className}`}>{children}</div>
}

export function Segmented<T extends string | number>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-sm">
      {options.map((o) => (
        <button key={String(o.value)} onClick={() => onChange(o.value)} aria-pressed={value === o.value}
          className={`rounded-md px-3 py-1.5 ${value === o.value ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'}`}>
          {o.label}
        </button>
      ))}
    </div>
  )
}
