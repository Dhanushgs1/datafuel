import type { ReactElement } from 'react'
import { useEffect } from 'react'
import { Layout } from './components/Layout'
import { navigate, usePath } from './router'
import { Dashboard } from './pages/Dashboard'
import { KeywordTracker } from './pages/KeywordTracker'
import { Campaigns } from './pages/Campaigns'
import { Products } from './pages/Products'
import { Inventory } from './pages/Inventory'
import { Pnl } from './pages/Pnl'
import { Reports } from './pages/Reports'
import { Assistant } from './pages/Assistant'
import { Marketplaces, SettingsPage } from './pages/Workspace'

const ROUTES: Record<string, () => ReactElement> = {
  '/flipkart/dashboard': Dashboard,
  '/flipkart/keyword-tracker': KeywordTracker,
  '/flipkart/campaigns': Campaigns,
  '/flipkart/products': Products,
  '/flipkart/inventory': Inventory,
  '/flipkart/pnl': Pnl,
  '/reports': Reports,
  '/assistant': Assistant,
  '/marketplaces': Marketplaces,
  '/settings': SettingsPage,
}

export default function App() {
  const path = usePath()
  const Page = ROUTES[path]
  useEffect(() => {
    if (!Page) navigate('/flipkart/dashboard')
  }, [Page])
  return <Layout path={path}>{Page ? <Page /> : null}</Layout>
}
