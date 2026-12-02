'use client'

import { useEffect, useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, FileText, MessageCircle, Plus, Search, Trash2 } from 'lucide-react'
import { useKhataViewModel } from '@/lib/viewmodels/useKhata'
import type { KhataEntryKind } from '@/lib/queries'
import { formatMoney, avatarColor, formatShortDate, initials } from '@/lib/format'
import { partyBalanceDelta } from '@/lib/ledger'
import { printSection } from '@/lib/print'
import type { Business, Transaction } from '@/lib/types'
import { Avatar } from '@/components/ui/Avatar'
import { Spinner } from '@/components/ui/Spinner'
import { LoadError } from '@/components/ui/LoadError'
import { RowMenu } from '@/components/ui/RowMenu'
import { useTransactionDelete } from '@/components/ui/useTransactionDelete'
import { AddPartyModal } from '@/components/modals/AddPartyModal'
import { KhataTransactionModal } from '@/components/modals/KhataTransactionModal'

type TxnTarget = { partyId: string; partyName: string; mode: KhataEntryKind }

/** wa.me needs the country code; Nepali mobiles are often saved as 98XXXXXXXX */
function whatsappNumber(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  return digits.length === 10 && digits.startsWith('9') ? `977${digits}` : digits
}

/** How a statement row moved the balance: + they owe more, − they owe less */
function statementRow(t: Transaction) {
  const delta = partyBalanceDelta(t)
  if (delta > 0) return { sign: '+', tone: t.is_credit ? 'credit' : 'in', label: t.category === 'Opening Balance' ? 'Opening balance' : t.is_credit ? 'Udhaar' : 'You paid' }
  if (delta < 0) return { sign: '−', tone: t.is_credit ? 'credit' : 'in', label: t.is_credit ? 'Bought on credit' : 'Payment' }
  return { sign: '', tone: 'neutral', label: t.category ?? (t.direction === 'money_in' ? 'Cash sale' : 'Cash expense') }
}

export function Khata({ business, focusPartyId }: { business: Business | null; focusPartyId?: string | null }) {
  const currency = business?.currency ?? 'NPR'
  const money = (minor: number) => formatMoney(minor, currency)
  const [showAddParty, setShowAddParty] = useState(false)
  // Snapshot of the party the entry is for, taken when the modal opens. If the list
  // re-syncs while the modal is open, the entry still goes to the same party.
  const [txnTarget, setTxnTarget] = useState<TxnTarget | null>(null)
  const {
    parties, setSelectedId, filter, setFilter, search, setSearch,
    filteredParties, party, partyTxns, loading, error, reloadParties, handlePartyAdded,
  } = useKhataViewModel()
  const { remove, element: undoToast } = useTransactionDelete(currency)

  // Opened from search or a notification: select that party
  useEffect(() => {
    if (focusPartyId) {
      setFilter('all')
      setSearch('')
      setSelectedId(focusPartyId)
    }
  }, [focusPartyId]) // eslint-disable-line react-hooks/exhaustive-deps

  if (loading) return <div className="page-content"><Spinner /></div>
  if (error && parties.length === 0) return <div className="page-content"><LoadError onRetry={reloadParties} /></div>

  return (
    <div className="page-content">
      {error && <LoadError onRetry={reloadParties} />}
      <div className="page-title-row">
        <div>
          <span className="eyebrow">Your people, your trust</span>
          <h1>Khata<span className="title-dot">.</span></h1>
          <p className="page-subtitle">Keep every promise and payment in one clear place.</p>
        </div>
        <button className="primary-button" onClick={() => setShowAddParty(true)}>
          <Plus size={17} /> Add party
        </button>
      </div>

      <div className="khata-layout card">
        {/* Party pane */}
        <div className="party-pane">
          <div className="pane-header">
            <strong>All parties</strong>
            <span className="count-badge">{parties.length}</span>
            <button className="icon-button" onClick={() => setShowAddParty(true)} aria-label="Add party">
              <Plus size={17} />
            </button>
          </div>
          <div className="small-search">
            <Search size={15} />
            <input placeholder="Find a party" value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          <div className="filter-tabs">
            <button className={filter === 'all' ? 'selected' : ''} onClick={() => setFilter('all')}>All <span>{parties.length}</span></button>
            <button className={filter === 'collect' ? 'selected' : ''} onClick={() => setFilter('collect')}>To collect <span>{parties.filter(p => p.balance_minor > 0).length}</span></button>
            <button className={filter === 'pay' ? 'selected' : ''} onClick={() => setFilter('pay')}>To pay <span>{parties.filter(p => p.balance_minor < 0).length}</span></button>
          </div>
          <div className="party-list">
            {filteredParties.length === 0 && (
              <div style={{ padding: '28px 16px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
                <p style={{ margin: 0, color: 'var(--text-subtle)', fontSize: '13px' }}>
                  {search ? `No parties match "${search}"` : 'No parties yet in your Khata.'}
                </p>
                {!search && (
                  <button className="secondary-button" onClick={() => setShowAddParty(true)} style={{ fontSize: '12px', padding: '7px 11px' }}>
                    <Plus size={14} /> Add your first party
                  </button>
                )}
              </div>
            )}
            {filteredParties.map(item => (
              <button
                className={`party-row ${item.id === party?.id ? 'selected' : ''}`}
                onClick={() => setSelectedId(item.id)}
                key={item.id}
              >
                <Avatar initials={initials(item.name)} color={avatarColor(item.name)} />
                <span>
                  <strong>{item.name}</strong>
                  <small>{item.phone ?? '—'}</small>
                </span>
                <span className={`party-balance ${item.balance_minor > 0 ? 'collect' : item.balance_minor < 0 ? 'pay' : 'settled'}`}>
                  <strong>{money(item.balance_minor)}</strong>
                  <small>{item.balance_minor > 0 ? 'to collect' : item.balance_minor < 0 ? 'to pay' : 'settled'}</small>
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Statement pane */}
        {party ? (
          <div className="statement-pane">
            <div className="statement-head">
              <div className="party-title">
                <Avatar initials={initials(party.name)} color={avatarColor(party.name)} />
                <div>
                  <h2>{party.name}</h2>
                  <span>{party.phone ?? 'No phone'}</span>
                </div>
              </div>
            </div>
            <div className="statement-balance">
              <div>
                <span>Net balance</span>
                <strong>{money(party.balance_minor)}</strong>
                <small>{party.balance_minor > 0 ? 'They owe you' : party.balance_minor < 0 ? 'You owe them' : 'Settled'}</small>
              </div>
              <div className="statement-actions no-print">
                {party.balance_minor > 0 && party.phone && (
                  <button
                    className="secondary-button whatsapp-button"
                    onClick={() => {
                      const msg = encodeURIComponent(
                        `Namaste ${party.name} ji, your outstanding balance at ${business?.name ?? 'our shop'} is ${money(party.balance_minor)}. Kindly settle at your earliest convenience. Thank you!`
                      )
                      window.open(`https://wa.me/${whatsappNumber(party.phone ?? '')}?text=${msg}`, '_blank', 'noopener,noreferrer')
                    }}
                    title="Send WhatsApp payment reminder"
                  >
                    <MessageCircle size={15} /> WhatsApp Reminder
                  </button>
                )}
                {party.balance_minor < 0 ? (
                  // You owe this party: supplier actions
                  <>
                    <button className="amber-button" onClick={() => setTxnTarget({ partyId: party.id, partyName: party.name, mode: 'purchase' })}>
                      <ArrowDownLeft size={15} /> Bought on credit
                    </button>
                    <button className="green-button" onClick={() => setTxnTarget({ partyId: party.id, partyName: party.name, mode: 'pay' })}>
                      <ArrowUpRight size={15} /> Pay them
                    </button>
                  </>
                ) : (
                  <>
                    <button className="amber-button" onClick={() => setTxnTarget({ partyId: party.id, partyName: party.name, mode: 'udhaar' })}>
                      <ArrowUpRight size={15} /> Give udhaar
                    </button>
                    <button className="green-button" onClick={() => setTxnTarget({ partyId: party.id, partyName: party.name, mode: 'payment' })}>
                      <ArrowDownLeft size={15} /> Receive payment
                    </button>
                  </>
                )}
              </div>
            </div>
            <div className="statement-table">
              <div className="statement-line head">
                <span>Date</span><span>Description</span><span>Type</span><span className="align-right">Amount</span><span className="no-print" />
              </div>
              {partyTxns.length === 0 && (
                <div className="statement-line statement-empty">
                  <span>No entries yet. Use “Give udhaar” or “Receive payment” above.</span>
                </div>
              )}
              {partyTxns.map(t => {
                const row = statementRow(t)
                return (
                  <div className="statement-line" key={t.id}>
                    <span className="muted-text">{formatShortDate(t.occurred_at)}</span>
                    <strong>{t.note ?? row.label}</strong>
                    <span className={`tag tag-${row.tone}`}>{row.label}</span>
                    <strong className={`align-right amount ${row.tone}`}>{row.sign} {money(t.amount_minor)}</strong>
                    <span className="no-print">
                      <RowMenu
                        label={`Actions for entry on ${formatShortDate(t.occurred_at)}`}
                        items={[{
                          label: 'Delete entry',
                          icon: <Trash2 size={15} />,
                          danger: true,
                          disabled: !!t.invoice_id,
                          hint: t.invoice_id ? 'Mark the invoice unpaid instead' : 'Their balance updates; you can undo',
                          onSelect: () => remove(t),
                        }]}
                      />
                    </span>
                  </div>
                )
              })}
            </div>
            <p className="statement-legend">+ means they owe you more (or you owe them less) · − the other way</p>
            <button className="outline-button no-print" onClick={() => printSection('statement')}>
              <FileText size={15} /> Print / save statement
            </button>
          </div>
        ) : (
          <div className="statement-pane" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-subtle)' }}>
            Select a party to view their statement.
          </div>
        )}
      </div>

      {showAddParty && (
        <AddPartyModal
          close={() => setShowAddParty(false)}
          onSaved={handlePartyAdded}
          currency={currency}
        />
      )}

      {txnTarget && (
        <KhataTransactionModal
          partyId={txnTarget.partyId}
          partyName={txnTarget.partyName}
          mode={txnTarget.mode}
          close={() => setTxnTarget(null)}
          onSaved={() => { reloadParties() }}
          currency={currency}
        />
      )}
      {undoToast}
    </div>
  )
}