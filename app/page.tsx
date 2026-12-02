'use client'

import { useEffect, useState } from 'react'
import { BarChart3, Boxes, FileText, LayoutDashboard, Plus, WalletCards } from 'lucide-react'
import { useSupabase } from '@/lib/supabase-provider'
import { useBusinessViewModel } from '@/lib/viewmodels/useBusiness'
import { Sidebar, type NavKey } from '@/components/Sidebar'
import { Topbar } from '@/components/Topbar'
import { Spinner } from '@/components/ui/Spinner'
import { Dashboard } from '@/components/views/Dashboard'
import { Khata } from '@/components/views/Khata'
import { Stock } from '@/components/views/Stock'
import { Invoices } from '@/components/views/Invoices'
import { Reports } from '@/components/views/Reports'
import { Settings } from '@/components/views/Settings'
import { QuickAdd } from '@/components/views/QuickAdd'
import { ShortcutsModal } from '@/components/modals/ShortcutsModal'
import { ReconciliationModal } from '@/components/modals/ReconciliationModal'
import { RealtimeSync } from '@/components/realtime-sync'
import { useNavigationStack } from '@/lib/useNavigationStack'
import { useTheme } from '@/lib/theme-provider'

const navItems: { label: NavKey; icon: typeof LayoutDashboard }[] = [
  { label: 'Pulse', icon: LayoutDashboard },
  { label: 'Khata', icon: WalletCards },
  { label: 'Stock', icon: Boxes },
  { label: 'Invoices', icon: FileText },
  { label: 'Reports', icon: BarChart3 },
]

/** Tell every screen to reload (they all listen for this; realtime fires it too) */
const refreshAll = () => window.dispatchEvent(new Event('galla-sync'))

export default function Page() {
  const { user, loading: authLoading } = useSupabase()
  const { toggleTheme } = useTheme()
  const { business, setBusiness } = useBusinessViewModel(user)
  const { active, push, navDirection } = useNavigationStack('Pulse')

  const [menuOpen, setMenuOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [showQuickAdd, setShowQuickAdd] = useState(false)
  const [showReconcile, setShowReconcile] = useState(false)
  const [showShortcuts, setShowShortcuts] = useState(false)
  // Set by search and notifications to open a specific party or item
  const [khataFocus, setKhataFocus] = useState<string | null>(null)
  const [stockSearch, setStockSearch] = useState<string | null>(null)

  const modalOpen = showQuickAdd || showReconcile || showShortcuts

  // Single-key shortcuts: N = add, [ = sidebar, ? = shortcuts, T = theme.
  // Ignored while typing, with modifier keys (⌘T is the browser's), or when a dialog is open.
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const target = e.target as HTMLElement | null
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return
      if (e.key === '?') { setShowShortcuts(prev => !prev); return }
      if (modalOpen || document.querySelector('.modal-backdrop')) return
      if (e.key === 'n' || e.key === 'N') setShowQuickAdd(true)
      else if (e.key === '[') setSidebarCollapsed(prev => !prev)
      else if (e.key === 't' || e.key === 'T') toggleTheme()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [toggleTheme, modalOpen])

  if (authLoading) {
    return <div className="app-loading"><Spinner /></div>
  }

  const openParty = (id: string) => { setKhataFocus(id); push('Khata') }
  const openItem = (name: string) => { setStockSearch(name); push('Stock') }

  const page = (() => {
    switch (active) {
      case 'Pulse':
        return (
          <Dashboard
            onAdd={() => setShowQuickAdd(true)}
            onReconcile={() => setShowReconcile(true)}
            onNavigate={k => push(k as NavKey)}
            business={business}
          />
        )
      case 'Khata': return <Khata business={business} focusPartyId={khataFocus} />
      case 'Stock': return <Stock business={business} initialSearch={stockSearch} />
      case 'Invoices': return <Invoices business={business} />
      case 'Reports': return <Reports business={business} />
      case 'Settings': return <Settings business={business} onBusinessUpdate={setBusiness} />
    }
  })()

  return (
    <div className="app-shell">
      <RealtimeSync userId={user?.id} />
      <Sidebar
        active={active}
        setActive={push}
        open={menuOpen}
        setOpen={setMenuOpen}
        collapsed={sidebarCollapsed}
        setCollapsed={setSidebarCollapsed}
        business={business}
        navItems={navItems}
        onOpenShortcuts={() => setShowShortcuts(true)}
      />
      <div className="main-shell">
        <Topbar
          onMenu={() => setMenuOpen(prev => !prev)}
          business={business}
          collapsed={sidebarCollapsed}
          onToggleSidebar={() => setSidebarCollapsed(prev => !prev)}
          onOpenParty={openParty}
          onOpenItem={openItem}
          onNavigate={key => push(key)}
        />
        <main>
          <div key={active} className={`main-view-container anim-${navDirection}`}>
            {page}
          </div>
        </main>
      </div>

      {/* Phone navigation: the main screens plus the most common action */}
      <nav className="bottom-nav" aria-label="Main">
        {navItems.slice(0, 2).map(({ label, icon: Icon }) => (
          <button key={label} className={active === label ? 'active' : ''} aria-current={active === label ? 'page' : undefined} onClick={() => push(label)}>
            <Icon size={20} /><span>{label}</span>
          </button>
        ))}
        <button className="bottom-nav-add" onClick={() => setShowQuickAdd(true)} aria-label="Add transaction">
          <Plus size={24} />
        </button>
        {navItems.slice(2, 4).map(({ label, icon: Icon }) => (
          <button key={label} className={active === label ? 'active' : ''} aria-current={active === label ? 'page' : undefined} onClick={() => push(label)}>
            <Icon size={20} /><span>{label}</span>
          </button>
        ))}
      </nav>

      {showQuickAdd && (
        <QuickAdd
          close={() => setShowQuickAdd(false)}
          onSaved={refreshAll}
          currency={business?.currency ?? 'NPR'}
          onNavigate={(key) => { setShowQuickAdd(false); push(key) }}
        />
      )}

      {showShortcuts && <ShortcutsModal close={() => setShowShortcuts(false)} />}

      {showReconcile && (
        <ReconciliationModal
          currency={business?.currency ?? 'NPR'}
          onClose={() => setShowReconcile(false)}
          onSuccess={refreshAll}
        />
      )}
    </div>
  )
}
