'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Bell, Boxes, Menu, Moon, Search, Sun, WalletCards } from 'lucide-react'
import { avatarColor, formatMoney, initials } from '@/lib/format'
import { getInventoryItems, getParties } from '@/lib/queries'
import type { Business, InventoryItem, Party } from '@/lib/types'
import { Avatar } from '@/components/ui/Avatar'
import { useTheme } from '@/lib/theme-provider'

type Lookup = { parties: Party[]; items: InventoryItem[] }

/** Parties and stock items, reloaded whenever data changes anywhere */
function useLookup() {
  const [data, setData] = useState<Lookup>({ parties: [], items: [] })
  const load = useCallback(() => {
    Promise.all([getParties(), getInventoryItems()])
      .then(([parties, items]) => setData({ parties, items }))
      .catch(() => { /* search and alerts just stay empty; each screen shows its own error */ })
  }, [])
  useEffect(() => {
    load()
    window.addEventListener('galla-sync', load)
    window.addEventListener('galla-demo-data-changed', load)
    return () => {
      window.removeEventListener('galla-sync', load)
      window.removeEventListener('galla-demo-data-changed', load)
    }
  }, [load])
  return data
}

type Result = { kind: 'party'; party: Party } | { kind: 'item'; item: InventoryItem }

function GlobalSearch({ lookup, currency, onOpenParty, onOpenItem }: {
  lookup: Lookup
  currency: string
  onOpenParty: (id: string) => void
  onOpenItem: (name: string) => void
}) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)

  // ⌘K / Ctrl+K anywhere, or "/" when not typing, focuses search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement | null)?.closest('input, textarea, select, [contenteditable="true"]')
      if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing)) {
        e.preventDefault()
        inputRef.current?.focus()
        setOpen(true)
      }
    }
    const onDown = (e: MouseEvent) => { if (!wrapRef.current?.contains(e.target as Node)) setOpen(false) }
    window.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onDown)
    }
  }, [])

  const q = query.trim().toLowerCase()
  const results: Result[] = q ? [
    ...lookup.parties
      .filter(p => p.name.toLowerCase().includes(q) || (p.phone ?? '').replace(/\D/g, '').includes(q.replace(/\D/g, '') || '\u0000'))
      .slice(0, 5)
      .map(party => ({ kind: 'party' as const, party })),
    ...lookup.items
      .filter(i => i.name.toLowerCase().includes(q) || (i.sku ?? '').toLowerCase().includes(q))
      .slice(0, 5)
      .map(item => ({ kind: 'item' as const, item })),
  ] : []

  const choose = (r: Result) => {
    if (r.kind === 'party') onOpenParty(r.party.id)
    else onOpenItem(r.item.name)
    setQuery('')
    setOpen(false)
    inputRef.current?.blur()
  }

  const onInputKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => Math.min(a + 1, results.length - 1)) }
    if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(a - 1, 0)) }
    if (e.key === 'Enter' && results[active]) { e.preventDefault(); choose(results[active]) }
    if (e.key === 'Escape') { setOpen(false); inputRef.current?.blur() }
  }

  return (
    <div className="top-search" ref={wrapRef}>
      <Search size={17} />
      <input
        ref={inputRef}
        value={query}
        onChange={e => { setQuery(e.target.value); setActive(0); setOpen(true) }}
        onFocus={() => setOpen(true)}
        onKeyDown={onInputKey}
        placeholder="Search parties and stock"
        aria-label="Search parties and stock"
        role="combobox"
        aria-expanded={open && q.length > 0}
        aria-controls="global-search-results"
      />
      <kbd aria-hidden="true">⌘ K</kbd>
      {open && q && (
        <div className="search-results" id="global-search-results" role="listbox">
          {results.length === 0 && <div className="search-empty">Nothing matches “{query}”</div>}
          {results.map((r, i) => (
            <button
              key={r.kind === 'party' ? r.party.id : r.item.id}
              type="button"
              role="option"
              aria-selected={i === active}
              className={`search-result${i === active ? ' active' : ''}`}
              onMouseEnter={() => setActive(i)}
              onClick={() => choose(r)}
            >
              {r.kind === 'party' ? (
                <>
                  <Avatar initials={initials(r.party.name)} color={avatarColor(r.party.name)} />
                  <span><strong>{r.party.name}</strong><small>{r.party.phone ?? 'Khata'}</small></span>
                  <em className={r.party.balance_minor > 0 ? 'amber-text' : r.party.balance_minor < 0 ? 'negative' : 'muted-text'}>
                    {r.party.balance_minor === 0 ? 'Settled' : `${formatMoney(r.party.balance_minor, currency)} ${r.party.balance_minor > 0 ? 'to collect' : 'to pay'}`}
                  </em>
                </>
              ) : (
                <>
                  <span className="search-item-icon"><Boxes size={15} /></span>
                  <span><strong>{r.item.name}</strong><small>Stock</small></span>
                  <em className="muted-text">{r.item.current_quantity} {r.item.unit}</em>
                </>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function Notifications({ lookup, business, onOpen }: {
  lookup: Lookup
  business: Business | null
  onOpen: (key: 'Khata' | 'Stock') => void
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const currency = business?.currency ?? 'NPR'

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    window.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onDown)
    }
  }, [open])

  const debtors = lookup.parties.filter(p => p.balance_minor > 0)
  const owed = debtors.reduce((s, p) => s + p.balance_minor, 0)
  const low = lookup.items.filter(i => i.current_quantity <= i.low_stock_threshold)
  const alerts = [
    business?.notify_payment_due !== false && debtors.length > 0 && {
      key: 'Khata' as const,
      icon: <WalletCards size={16} />,
      title: `${debtors.length} ${debtors.length === 1 ? 'customer owes' : 'customers owe'} you ${formatMoney(owed, currency)}`,
      detail: 'Send WhatsApp reminders from their khata',
    },
    business?.notify_low_stock !== false && low.length > 0 && {
      key: 'Stock' as const,
      icon: <Boxes size={16} />,
      title: `${low.length} ${low.length === 1 ? 'item is' : 'items are'} low on stock`,
      detail: low.slice(0, 3).map(i => i.name).join(', ') + (low.length > 3 ? '…' : ''),
    },
  ].filter(Boolean) as { key: 'Khata' | 'Stock'; icon: React.ReactNode; title: string; detail: string }[]

  return (
    <div className="notification-anchor" ref={ref}>
      <button
        className="icon-button notification"
        onClick={() => setOpen(v => !v)}
        aria-label={alerts.length ? `Notifications, ${alerts.length} new` : 'Notifications'}
        aria-expanded={open}
      >
        <Bell size={18} />
        {alerts.length > 0 && <span />}
      </button>
      {open && (
        <div className="notification-popover" role="dialog" aria-labelledby="notifications-title">
          <div className="notification-popover-arrow" />
          <div className="modal-head">
            <h2 id="notifications-title">Notifications</h2>
          </div>
          {alerts.length === 0 ? (
            <div className="notification-empty">
              <Bell size={20} />
              <p>You&apos;re all caught up.</p>
              <span>No money due and nothing low on stock.</span>
            </div>
          ) : (
            <div className="notification-list">
              {alerts.map(a => (
                <button key={a.key} type="button" className="notification-item" onClick={() => { setOpen(false); onOpen(a.key) }}>
                  <span className="notification-item-icon">{a.icon}</span>
                  <span><strong>{a.title}</strong><small>{a.detail}</small></span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export function Topbar({
  onMenu,
  business,
  collapsed = false,
  onToggleSidebar,
  onOpenParty,
  onOpenItem,
  onNavigate,
}: {
  onMenu: () => void
  business: Business | null
  collapsed?: boolean
  onToggleSidebar?: () => void
  onOpenParty: (id: string) => void
  onOpenItem: (name: string) => void
  onNavigate: (key: 'Khata' | 'Stock') => void
}) {
  const { resolvedTheme, toggleTheme } = useTheme()
  const lookup = useLookup()
  const displayName = business?.name ?? 'My Business'

  return (
    <header className="topbar">
      <button className="icon-button menu-button mobile-menu-btn" onClick={onMenu} aria-label="Open menu">
        <Menu size={20} />
      </button>

      {collapsed && onToggleSidebar && (
        <button className="icon-button desktop-expand-btn" onClick={onToggleSidebar} aria-label="Expand sidebar" title="Expand sidebar ([)">
          <Menu size={19} />
        </button>
      )}

      <GlobalSearch lookup={lookup} currency={business?.currency ?? 'NPR'} onOpenParty={onOpenParty} onOpenItem={onOpenItem} />

      <div className="top-actions">
        <button
          className="icon-button theme-toggle-btn"
          onClick={toggleTheme}
          aria-label={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} mode`}
          title={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} mode (T)`}
        >
          {resolvedTheme === 'dark' ? <Sun size={18} className="theme-icon theme-sun" /> : <Moon size={18} className="theme-icon theme-moon" />}
        </button>
        <Notifications lookup={lookup} business={business} onOpen={onNavigate} />
        <Avatar initials={initials(displayName)} color={avatarColor(displayName)} />
      </div>
    </header>
  )
}
