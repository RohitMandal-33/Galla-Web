'use client'

import { useRef, useEffect, useState } from 'react'
import {
  X,
  ShoppingCart,
  TrendingDown,
  ArrowDownLeft,
  ArrowUpRight,
  CreditCard,
  FileText,
  ChevronRight,
  Clock,
  UserCircle2,
  Plus,
} from 'lucide-react'
import { useAddTransactionViewModel, type TxnType } from '@/lib/viewmodels/useAddTransaction'
import type { NavKey } from '@/components/Sidebar'
import type { Party } from '@/lib/types'
import { minorToDisplay } from '@/lib/queries'
import { formatOccurred, initials, avatarColor } from '@/lib/format'
import { Avatar } from '@/components/ui/Avatar'
import { AddPartyModal } from '@/components/modals/AddPartyModal'

/* ─── Transaction type config ──────────────────────────────────── */
const TXN_TYPES: {
  key: TxnType
  label: string
  icon: React.ElementType
  color: string
  bg: string
  border: string
  dir: 'in' | 'out'
  hint: string
}[] = [
  {
    key: 'sale',
    label: 'Sale',
    icon: ShoppingCart,
    color: 'var(--positive)',
    bg: 'var(--positive-bg)',
    border: 'var(--positive-border)',
    dir: 'in',
    hint: 'Record a product or service sale',
  },
  {
    key: 'expense',
    label: 'Expense',
    icon: TrendingDown,
    color: 'var(--negative)',
    bg: 'var(--negative-bg)',
    border: 'var(--negative-border)',
    dir: 'out',
    hint: 'Log a business expense or cost',
  },
  {
    key: 'receive',
    label: 'Receive',
    icon: ArrowDownLeft,
    color: 'var(--primary-text)',
    bg: 'var(--primary-soft)',
    border: 'var(--primary-border)',
    dir: 'in',
    hint: 'Money a customer pays back against their khata',
  },
  {
    key: 'paid',
    label: 'Paid',
    icon: ArrowUpRight,
    color: 'var(--warning)',
    bg: 'var(--warning-bg)',
    border: 'var(--warning-border)',
    dir: 'out',
    hint: 'Money you pay a supplier against what you owe',
  },
  {
    key: 'invoice',
    label: 'Invoice',
    icon: FileText,
    color: 'var(--warning)',
    bg: 'var(--warning-bg)',
    border: 'var(--warning-border)',
    dir: 'in',
    hint: 'Create a printable invoice',
  },
]

/* ─── Sub-components ───────────────────────────────────────────── */

function TxnTypeGrid({
  selected,
  onSelect,
  onInvoice,
}: {
  selected: TxnType | null
  onSelect: (t: TxnType) => void
  onInvoice: () => void
}) {
  return (
    <div className="txn-type-grid">
      {TXN_TYPES.map(t => {
        const Icon = t.icon
        const active = selected === t.key
        const isInvoice = t.key === 'invoice'
        return (
          <button
            key={t.key}
            id={`txn-type-${t.key}`}
            className={`txn-type-tile${active ? ' active' : ''}${isInvoice ? ' txn-type-redirect' : ''}`}
            style={
              active
                ? {
                    background: t.bg,
                    borderColor: t.border,
                    color: t.color,
                  }
                : {}
            }
            onClick={() => isInvoice ? onInvoice() : onSelect(t.key)}
            title={isInvoice ? 'Go to Invoices section' : t.hint}
            aria-pressed={!isInvoice ? active : undefined}
          >
            <span
              className="txn-tile-icon"
              style={active ? { background: t.bg, color: t.color } : {}}
            >
              <Icon size={17} />
            </span>
            <span className="txn-tile-label">{t.label}</span>
            {isInvoice ? (
              <span className="txn-tile-redirect-arrow">↗</span>
            ) : t.dir === 'in' ? (
              <span className="txn-tile-dir in">+</span>
            ) : (
              <span className="txn-tile-dir out">−</span>
            )}
          </button>
        )
      })}
    </div>
  )
}

function CreditToggle({
  isCredit,
  onChange,
  kind,
}: {
  isCredit: boolean
  onChange: (value: boolean) => void
  kind: 'sale' | 'expense'
}) {
  return (
    <button
      type="button"
      className={`credit-toggle${isCredit ? ' active' : ''}`}
      role="switch"
      aria-checked={isCredit}
      onClick={() => onChange(!isCredit)}
    >
      <span className="credit-toggle-icon"><CreditCard size={14} /></span>
      <span>
        <strong>Credit / Udhar</strong>
        <small>{isCredit ? (kind === 'sale' ? 'Not paid yet: goes on their khata' : 'Not paid yet: you owe the supplier') : 'Paid now in cash'}</small>
      </span>
      <span className="credit-toggle-track"><span /></span>
    </button>
  )
}

function PartyDropdown({
  parties,
  selected,
  onSelect,
  onAddParty,
  query,
  onQuery,
  required,
}: {
  parties: Party[]
  selected: Party | null
  onSelect: (party: Party | null) => void
  onAddParty: () => void
  query: string
  onQuery: (q: string) => void
  required: boolean
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (open) {
      onQuery('')
      searchRef.current?.focus()
    }
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  return (
    <div className="party-search-wrap" ref={ref} data-enter-ignore>
      <button
        id="party-dropdown-trigger"
        type="button"
        className="party-select-trigger"
        onClick={() => setOpen(value => !value)}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        {selected ? selected.name : required ? 'Choose a party' : 'Select a party (optional)'}
        <ChevronRight size={14} className={`party-select-chevron${open ? ' open' : ''}`} />
      </button>
      {open && (
        <div className="party-dropdown" role="listbox">
          <div className="party-dropdown-search">
            <input
              ref={searchRef}
              value={query}
              onChange={e => onQuery(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter' && parties.length > 0) { onSelect(parties[0]); setOpen(false) }
                if (e.key === 'Escape') { e.stopPropagation(); setOpen(false) }
              }}
              placeholder="Search parties"
              aria-label="Search parties"
            />
          </div>
          <button
            type="button"
            className="party-dropdown-row party-dropdown-add"
            onClick={() => { setOpen(false); onAddParty() }}
          >
            <span className="party-dropdown-add-icon"><Plus size={14} /></span>
            <strong>Add new party</strong>
          </button>
          {selected && (
            <button
              type="button"
              className="party-dropdown-row party-dropdown-clear"
              onClick={() => { onSelect(null); setOpen(false) }}
            >
              <span className="party-dropdown-clear-icon"><X size={13} /></span>
              <strong>Remove selected party</strong>
            </button>
          )}
          {parties.map(p => {
            const color = avatarColor(p.name)
            return (
              <button
                key={p.id}
                type="button"
                className="party-dropdown-row"
                role="option"
                aria-selected={selected?.id === p.id}
                onClick={() => { onSelect(p); setOpen(false) }}
              >
                <Avatar initials={initials(p.name)} color={color} />
                <div className="party-dropdown-info">
                  <strong>{p.name}</strong>
                  {p.phone && <small>{p.phone}</small>}
                </div>
                <ChevronRight size={13} className="party-dropdown-chevron" />
              </button>
            )
          })}
          {parties.length === 0 && <div className="party-dropdown-empty">{query ? `No party matches "${query}"` : 'No parties yet'}</div>}
        </div>
      )}
    </div>
  )
}

function RecentFeed({
  txns,
  loading,
  currency,
  partyName,
}: {
  txns: import('@/lib/types').Transaction[]
  loading: boolean
  currency: string
  partyName?: string
}) {
  return (
    <div className="recent-feed">
      <div className="recent-feed-header">
        <Clock size={12} />
        {partyName ? `Recent with ${partyName}` : 'Recent transactions'}
      </div>
      {loading ? (
        <div className="recent-feed-loading">
          <span className="recent-feed-skeleton" />
          <span className="recent-feed-skeleton" />
          <span className="recent-feed-skeleton" />
        </div>
      ) : txns.length === 0 ? (
        <div className="recent-feed-empty">
          <UserCircle2 size={22} />
          <span>No transactions yet</span>
        </div>
      ) : (
        txns.map(t => {
          const name = t.parties?.name ?? t.note ?? 'Manual entry'
          const color = avatarColor(name)
          const isIn = t.direction === 'money_in'
          return (
            <div key={t.id} className="recent-feed-row">
              <Avatar initials={initials(name)} color={color} />
              <div className="recent-feed-info">
                <strong>{name}</strong>
                <small>{t.category ?? (isIn ? 'Money in' : 'Money out')} · {formatOccurred(t.occurred_at)}</small>
              </div>
              <span className={`recent-feed-amount ${isIn ? 'in' : 'out'}`}>
                {isIn ? '+' : '−'}{minorToDisplay(t.amount_minor, currency)}
              </span>
            </div>
          )
        })
      )}
    </div>
  )
}

/* ─── Main component ───────────────────────────────────────────── */

export function QuickAdd({
  close,
  onSaved,
  currency,
  onNavigate,
}: {
  close: () => void
  onSaved: () => void
  currency: string
  onNavigate?: (key: NavKey) => void
}) {
  const handleInvoiceRedirect = () => {
    close()
    onNavigate?.('Invoices')
  }
  const vm = useAddTransactionViewModel(currency, onSaved, close)
  const {
    txnType, setTxnType,
    amountStr, setAmountStr,
    note, setNote,
    isCredit, setIsCredit, canBeCredit, needsParty,
    saving, error, save,
    parties, partyQuery, setPartyQuery,
    selectedParty, selectParty,
    addPartyToSelection,
    recentTxns, recentLoading,
  } = vm
  const [showAddParty, setShowAddParty] = useState(false)

  const activeMeta = txnType ? TXN_TYPES.find(t => t.key === txnType) : null
  const partyRequired = needsParty || (canBeCredit && isCredit)

  return (
    <div className="modal-backdrop" onClick={close}>
      <div
        className={`add-txn-modal${txnType ? '' : ' add-txn-modal-compact'}`}
        onClick={e => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-txn-title"
      >
        {/* ── Header ── */}
        <div className="add-txn-header">
          <div>
            <span className="eyebrow">New transaction</span>
            <h2 className="add-txn-title" id="add-txn-title">Add Transaction</h2>
          </div>
          <button className="icon-button" onClick={close} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="add-txn-body">
          {/* ── Left column ── */}
          <div className="add-txn-left">
            {/* Step 1: type */}
            <div className="add-txn-section">
              <p className="add-txn-step-label">
                <span className="step-badge">1</span>
                What type of transaction?
              </p>
              <TxnTypeGrid selected={txnType} onSelect={setTxnType} onInvoice={handleInvoiceRedirect} />
              {activeMeta && <p className="add-txn-hint">{activeMeta.hint}</p>}
            </div>

            {/* Step 2: amount, note, credit */}
            {txnType && (
              <div className="add-txn-section">
                <p className="add-txn-step-label">
                  <span className="step-badge">2</span>
                  Details
                </p>
                {error && <div className="auth-error" role="alert" style={{ marginBottom: '10px' }}>{error}</div>}
                <label className="add-txn-label">
                  Amount
                  <div className="input-currency-wrapper">
                    <span className="currency-prefix">{currency}</span>
                    <input
                      id="txn-amount-input"
                      autoFocus
                      inputMode="decimal"
                      autoComplete="off"
                      placeholder="0.00"
                      value={amountStr}
                      onChange={e => setAmountStr(e.target.value)}
                      style={{ paddingLeft: `${currency.length * 9 + 20}px` }}
                    />
                  </div>
                </label>
                <label className="add-txn-label" style={{ marginTop: '10px' }}>
                  Note <span style={{ textTransform: 'none', fontSize: '12px', color: 'var(--text-subtle)' }}>(optional)</span>
                  <input
                    id="txn-note-input"
                    placeholder={txnType === 'expense' ? 'e.g. Electricity bill' : txnType === 'sale' ? 'e.g. 2 kg sugar, 1 oil' : 'e.g. Paid via eSewa'}
                    value={note}
                    onChange={e => setNote(e.target.value)}
                  />
                </label>
                {canBeCredit && <CreditToggle isCredit={isCredit} onChange={setIsCredit} kind={txnType === 'sale' ? 'sale' : 'expense'} />}
              </div>
            )}

            {/* Step 3: party */}
            {txnType && (
              <div className="add-txn-section">
                <p className="add-txn-step-label">
                  <span className="step-badge">3</span>
                  Party {!partyRequired && <span style={{ fontWeight: 400, color: 'var(--text-subtle)' }}>(optional)</span>}
                </p>
                <PartyDropdown
                  parties={parties}
                  selected={selectedParty}
                  onSelect={selectParty}
                  onAddParty={() => setShowAddParty(true)}
                  query={partyQuery}
                  onQuery={setPartyQuery}
                  required={partyRequired}
                />
                {selectedParty && (
                  <div className="selected-party-badge">
                    <Avatar
                      initials={initials(selectedParty.name)}
                      color={avatarColor(selectedParty.name)}
                    />
                    <div>
                      <strong>{selectedParty.name}</strong>
                      {selectedParty.phone && <small>{selectedParty.phone}</small>}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Save */}
            {txnType && (
              <button
                id="txn-save-btn"
                className="primary-button full-button"
                style={{ marginTop: '4px' }}
                onClick={save}
                disabled={saving}
              >
                {saving ? 'Saving…' : `Save ${activeMeta?.label ?? 'Transaction'}`}
              </button>
            )}
            <span className="modal-hint">{txnType ? 'Press Enter to save · Esc to close' : 'Pick a type to start · Esc to close'}</span>
          </div>

          {/* ── Right column: recent feed ── */}
          {txnType && (
            <div className="add-txn-right">
              <RecentFeed
                txns={recentTxns}
                loading={recentLoading}
                currency={currency}
                partyName={selectedParty?.name}
              />
            </div>
          )}
        </div>
      </div>
      {showAddParty && (
        <AddPartyModal
          close={() => setShowAddParty(false)}
          onSaved={(party: Party) => {
            addPartyToSelection(party)
            setShowAddParty(false)
          }}
          currency={currency}
        />
      )}
    </div>
  )
}
