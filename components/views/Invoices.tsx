'use client'

import Image from 'next/image'
import { CheckCircle2, Clock, FileText, Plus, Printer, Trash2, ArrowLeft, RefreshCw } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useInvoicesViewModel, type InvoiceLineInput } from '@/lib/viewmodels/useInvoices'
import { getInvoiceItems } from '@/lib/queries'
import { invoiceTotals, localDateKey, type InvoiceTotals } from '@/lib/ledger'
import { formatLongDate, formatMoney } from '@/lib/format'
import { printSection } from '@/lib/print'
import type { Business, Invoice } from '@/lib/types'
import { LoadError } from '@/components/ui/LoadError'

interface EditableLine {
  id: string
  inventory_item_id?: string | null
  description: string
  quantity: number
  unit_price: number
}

/** Everything the paper needs: either the draft being typed, or a saved invoice */
interface PaperData {
  number: string | null
  partyName: string
  partyPhone?: string | null
  issueDate: string
  dueDate?: string | null
  notes?: string | null
  lines: { description: string; quantity: number; unitMinor: number }[]
  totals: InvoiceTotals
  taxRatePct: number
  paid: boolean
}

const newLine = (): EditableLine => ({ id: String(Date.now() + Math.random()), description: '', quantity: 1, unit_price: 0 })
const toMinor = (rupees: number) => Math.round((Number(rupees) || 0) * 100)

function InvoicePaper({ data, business, currency }: { data: PaperData; business: Business | null; currency: string }) {
  const money = (minor: number) => formatMoney(minor, currency, 'always')
  return (
    <div className="paper">
      {data.paid && <div className="paper-stamp">Paid</div>}
      <div className="paper-header">
        <Image src="/galla_logo.png" alt="" width={28} height={28} className="paper-logo-img" />
        <div>
          <strong>{business?.name ?? 'My Business'}</strong>
          <span>Tax invoice</span>
        </div>
        <span className="paper-invoice">
          INVOICE<br />
          <b>{data.number ? `# ${data.number}` : 'DRAFT'}</b>
        </span>
      </div>
      <div className="paper-rule" />
      <div className="bill-row">
        <div>
          <small>BILLED TO</small>
          <strong>{data.partyName}</strong>
          {data.partyPhone && <span>{data.partyPhone}</span>}
        </div>
        <div>
          <small>DATE ISSUED</small>
          <strong>{formatLongDate(data.issueDate)}</strong>
          {data.dueDate && <span>Due {formatLongDate(data.dueDate)}</span>}
        </div>
      </div>
      <div className="paper-items">
        <div className="paper-item head">
          <span>DESCRIPTION</span><span>QTY</span><span>RATE</span><span>AMOUNT</span>
        </div>
        {data.lines.map((l, i) => (
          <div className="paper-item" key={i}>
            <span>{l.description || `Item ${i + 1}`}</span>
            <span>{l.quantity}</span>
            <span>{money(l.unitMinor)}</span>
            <strong>{money(Math.round(l.quantity * l.unitMinor))}</strong>
          </div>
        ))}
      </div>
      <div className="paper-sums">
        <span>Subtotal</span><span>{money(data.totals.subtotal)}</span>
        <span>VAT ({data.taxRatePct}%)</span><span>{money(data.totals.tax)}</span>
      </div>
      <div className="paper-total">
        <span>Total {data.paid ? 'paid' : 'due'}</span>
        <strong>{money(data.totals.total)}</strong>
      </div>
      <div className="paper-footer">
        {data.notes ? <div className="paper-note">Note: {data.notes}</div> : null}
        Thank you for your business.<br />
        <span>{business?.name ?? 'My Business'} · Made with Galla</span>
      </div>
    </div>
  )
}

export function Invoices({ business }: { business: Business | null }) {
  const currency = business?.currency ?? 'NPR'
  const taxRatePct = business?.tax_rate_pct ?? 13
  const money = (minor: number) => formatMoney(minor, currency, 'always')

  const {
    invoices, parties, inventoryItems, loading, saving, error, loadError, setError,
    handleCreateInvoice, handleMarkPaid, handleMarkUnpaid, reload,
  } = useInvoicesViewModel()

  const [view, setView] = useState<'create' | 'history'>('create')
  const [selectedPartyId, setSelectedPartyId] = useState<string>('')
  // Local date: toISOString() would give yesterday's date before 5:45 AM in Nepal
  const [issueDate, setIssueDate] = useState<string>(() => localDateKey(new Date()))
  const [dueDate, setDueDate] = useState<string>('')
  const [notes, setNotes] = useState<string>('')
  const [isPaidNow, setIsPaidNow] = useState<boolean>(false)
  const [lines, setLines] = useState<EditableLine[]>([newLine()])
  /** A saved invoice shown in the preview, ready to print */
  const [saved, setSaved] = useState<PaperData | null>(null)
  const [opening, setOpening] = useState(false)

  const selectedParty = useMemo(() => parties.find(p => p.id === selectedPartyId), [parties, selectedPartyId])

  // Same maths (in paisa) as the saved invoice, so the preview total always matches
  const totals = useMemo(
    () => invoiceTotals(lines.map(l => ({ quantity: Number(l.quantity) || 0, unit_price_minor: toMinor(l.unit_price) })), taxRatePct),
    [lines, taxRatePct]
  )

  const draft: PaperData = {
    number: null,
    partyName: selectedParty?.name ?? 'Walk-in customer',
    partyPhone: selectedParty?.phone,
    issueDate,
    dueDate: dueDate || null,
    notes: notes.trim() || null,
    lines: lines.map(l => ({ description: l.description, quantity: Number(l.quantity) || 0, unitMinor: toMinor(l.unit_price) })),
    totals,
    taxRatePct,
    paid: isPaidNow,
  }

  const handleItemSelect = (index: number, itemId: string) => {
    const item = inventoryItems.find(i => i.id === itemId)
    setLines(prev => prev.map((l, i) => i !== index ? l : item
      ? { ...l, inventory_item_id: item.id, description: item.name, unit_price: item.sale_price_minor / 100 }
      : { ...l, inventory_item_id: null }))
  }

  const updateLine = (index: number, field: keyof EditableLine, val: string | number) => {
    setLines(prev => prev.map((l, i) => (i === index ? { ...l, [field]: val } : l)))
  }

  const startNew = () => {
    setSaved(null)
    setLines([newLine()])
    setNotes('')
    setIsPaidNow(false)
    setSelectedPartyId('')
    setDueDate('')
    setIssueDate(localDateKey(new Date()))
    setError(null)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const filled = lines.filter(l => l.description.trim())
    if (filled.length === 0) {
      setError('Add at least one item with a description.')
      return
    }
    if (totals.total <= 0) {
      setError('Add a rate to at least one item, so the invoice has a total.')
      return
    }
    const linePayload: InvoiceLineInput[] = filled.map(l => ({
      description: l.description.trim(),
      quantity: Number(l.quantity) || 1,
      unit_price_minor: toMinor(l.unit_price),
      inventory_item_id: l.inventory_item_id ?? null,
    }))
    try {
      const inv = await handleCreateInvoice({
        partyId: selectedPartyId || null,
        issueDate,
        dueDate: dueDate || null,
        taxRatePct,
        notes: notes.trim() || null,
        lines: linePayload,
        isPaidNow,
      })
      setSaved({
        ...draft,
        number: inv.invoice_number,
        lines: linePayload.map(l => ({ description: l.description, quantity: l.quantity, unitMinor: l.unit_price_minor })),
        totals: { subtotal: inv.subtotal_minor, tax: inv.tax_minor, total: inv.total_minor },
        paid: inv.status === 'paid',
      })
    } catch {
      // The viewmodel shows the error
    }
  }

  /** Open a past invoice in the preview so it can be printed again */
  const openInvoice = async (inv: Invoice) => {
    setOpening(true)
    setError(null)
    try {
      const items = await getInvoiceItems(inv.id)
      const party = parties.find(p => p.id === inv.party_id)
      setSaved({
        number: inv.invoice_number,
        partyName: inv.parties?.name ?? inv.party_name ?? 'Walk-in customer',
        partyPhone: party?.phone,
        issueDate: inv.issue_date,
        dueDate: inv.due_date,
        notes: inv.notes,
        lines: items.map(i => ({ description: i.description, quantity: i.quantity, unitMinor: i.unit_price_minor })),
        totals: { subtotal: inv.subtotal_minor, tax: inv.tax_minor, total: inv.total_minor },
        taxRatePct: inv.tax_rate_pct,
        paid: inv.status === 'paid',
      })
      setView('create')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not open the invoice.')
    } finally {
      setOpening(false)
    }
  }

  const paper = saved ?? draft

  return (
    <div className="page-content">
      <div className="page-title-row">
        <div>
          <span className="eyebrow">Look sharp, get paid</span>
          <h1>Invoicing<span className="title-dot">.</span></h1>
          <p className="page-subtitle">Create, print and track invoices. Paid invoices count as cash in.</p>
        </div>
        <div className="title-actions">
          {view === 'create' ? (
            <button className="secondary-button" onClick={() => setView('history')}>
              <FileText size={16} /> Past invoices ({invoices.length})
            </button>
          ) : (
            <button className="secondary-button" onClick={() => setView('create')}>
              <ArrowLeft size={16} /> New invoice
            </button>
          )}
          <button className="icon-button" onClick={() => reload()} aria-label="Refresh invoices" title="Refresh invoices">
            <RefreshCw size={15} />
          </button>
        </div>
      </div>

      {loadError && <LoadError onRetry={reload} />}
      {error && <div className="form-error" role="alert">{error}</div>}

      {view === 'history' ? (
        <div className="card invoice-history">
          <div className="invoice-history-head">
            <h2>Invoice history</h2>
            <button className="primary-button" onClick={() => { startNew(); setView('create') }}>
              <Plus size={15} /> Create invoice
            </button>
          </div>

          {loading ? (
            <p className="invoice-history-empty">Loading invoices…</p>
          ) : invoices.length === 0 ? (
            <div className="invoice-history-empty">
              <FileText size={36} />
              <strong>No invoices yet</strong>
              <p>Create your first invoice to bill a customer.</p>
              <button className="primary-button" onClick={() => setView('create')}>Create invoice now</button>
            </div>
          ) : (
            <div className="table-scroll">
              <table className="invoice-table">
                <thead>
                  <tr>
                    <th>Invoice #</th><th>Customer</th><th>Date</th><th>Due</th>
                    <th className="num">Amount</th><th>Status</th><th className="num">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.map(inv => {
                    const isPaid = inv.status === 'paid'
                    return (
                      <tr key={inv.id}>
                        <td className="strong">{inv.invoice_number}</td>
                        <td>{inv.parties?.name ?? inv.party_name ?? 'Walk-in customer'}</td>
                        <td className="muted-text">{formatLongDate(inv.issue_date)}</td>
                        <td className="muted-text">{inv.due_date ? formatLongDate(inv.due_date) : '—'}</td>
                        <td className="num strong">{money(inv.total_minor)}</td>
                        <td>
                          <span className={`status-pill ${isPaid ? 'paid' : 'unpaid'}`}>
                            {isPaid ? <CheckCircle2 size={12} /> : <Clock size={12} />}
                            {isPaid ? 'Paid' : 'Unpaid'}
                          </span>
                        </td>
                        <td className="num">
                          <div className="invoice-actions">
                            <button className="small-button" onClick={() => openInvoice(inv)} disabled={opening}>
                              <Printer size={13} /> View / print
                            </button>
                            {isPaid ? (
                              <button className="small-button" onClick={() => handleMarkUnpaid(inv.id)} disabled={saving}>Mark unpaid</button>
                            ) : (
                              <button className="small-button primary" onClick={() => handleMarkPaid(inv.id)} disabled={saving}>Mark paid</button>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="invoice-layout">
          {saved ? (
            <div className="card invoice-editor invoice-saved">
              <CheckCircle2 size={28} className="positive" />
              <h2>Invoice {saved.number}</h2>
              <p>
                {saved.paid
                  ? `Saved as paid. ${formatMoney(saved.totals.total, currency, 'always')} was added to cash in hand.`
                  : `Saved as unpaid. Mark it paid from Past invoices when the money comes in.`}
              </p>
              <div className="invoice-saved-actions">
                <button className="primary-button" onClick={() => printSection('invoice')}><Printer size={16} /> Print / save PDF</button>
                <button className="secondary-button" onClick={startNew}><Plus size={16} /> New invoice</button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="card invoice-editor" noValidate>
              <div className="editor-top">
                <span className="eyebrow">New invoice</span>
                <span className="invoice-number">Numbered when saved</span>
              </div>

              <div className="form-grid">
                <label>Bill to
                  <select value={selectedPartyId} onChange={e => setSelectedPartyId(e.target.value)}>
                    <option value="">Walk-in customer</option>
                    {parties.map(p => (
                      <option key={p.id} value={p.id}>{p.name}{p.phone ? ` (${p.phone})` : ''}</option>
                    ))}
                  </select>
                </label>
                <label>Issue date
                  <input type="date" value={issueDate} onChange={e => setIssueDate(e.target.value)} required />
                </label>
                <label>Due date (optional)
                  <input type="date" value={dueDate} min={issueDate} onChange={e => setDueDate(e.target.value)} />
                </label>
                <label>Notes / terms
                  <input type="text" placeholder="Thank you for your business!" value={notes} onChange={e => setNotes(e.target.value)} />
                </label>
              </div>

              <div className="line-items-head">
                <span>Item</span><span>Qty</span><span>Rate</span><span className="num">Total</span><span />
              </div>

              {lines.map((line, idx) => (
                <div className="line-item" key={line.id}>
                  <div>
                    {inventoryItems.length > 0 && (
                      <select
                        className="line-item-picker"
                        aria-label={`Pick a stock item for line ${idx + 1}`}
                        value={line.inventory_item_id ?? ''}
                        onChange={e => handleItemSelect(idx, e.target.value)}
                      >
                        <option value="">Pick from stock…</option>
                        {inventoryItems.map(item => (
                          <option key={item.id} value={item.id}>{item.name} ({formatMoney(item.sale_price_minor, currency)})</option>
                        ))}
                      </select>
                    )}
                    <input
                      aria-label={`Description for line ${idx + 1}`}
                      placeholder="Item or service"
                      value={line.description}
                      onChange={e => updateLine(idx, 'description', e.target.value)}
                    />
                  </div>
                  <input
                    type="number" min="0" step="any" inputMode="decimal"
                    aria-label={`Quantity for line ${idx + 1}`}
                    value={line.quantity}
                    onChange={e => updateLine(idx, 'quantity', parseFloat(e.target.value) || 0)}
                  />
                  <input
                    type="number" min="0" step="any" inputMode="decimal" placeholder="0.00"
                    aria-label={`Rate in ${currency} for line ${idx + 1}`}
                    value={line.unit_price || ''}
                    onChange={e => updateLine(idx, 'unit_price', parseFloat(e.target.value) || 0)}
                  />
                  <strong className="num">{formatMoney(Math.round((Number(line.quantity) || 0) * toMinor(line.unit_price)), currency, 'always')}</strong>
                  {lines.length > 1 ? (
                    <button type="button" className="line-remove" onClick={() => setLines(prev => prev.filter((_, i) => i !== idx))} aria-label={`Remove line ${idx + 1}`}>
                      <Trash2 size={14} />
                    </button>
                  ) : <span />}
                </div>
              ))}

              <button type="button" className="add-line" onClick={() => setLines(prev => [...prev, newLine()])}>
                <Plus size={15} /> Add line item
              </button>

              <label className="paid-now">
                <input type="checkbox" checked={isPaidNow} onChange={e => setIsPaidNow(e.target.checked)} />
                <span><strong>Paid in full now</strong> · adds the total to cash in hand</span>
              </label>

              <div className="invoice-total">
                <span>Subtotal</span>
                <strong>{money(totals.subtotal)}</strong>
                <span>VAT ({taxRatePct}%)</span>
                <strong>{money(totals.tax)}</strong>
                <span className="total-label">Total {isPaidNow ? 'paid' : 'due'}</span>
                <strong className="grand-total">{money(totals.total)}</strong>
              </div>

              <button type="submit" disabled={saving} className="primary-button full-button">
                <FileText size={16} /> {saving ? 'Saving…' : 'Save invoice'}
              </button>
            </form>
          )}

          <div className="card invoice-preview">
            <div className="preview-toolbar">
              <span>{saved ? `Invoice ${saved.number}` : 'Live preview'}</span>
              <span className="preview-active">A4</span>
            </div>
            <InvoicePaper data={paper} business={business} currency={currency} />
            <button className="outline-button print-button" onClick={() => printSection('invoice')}>
              <Printer size={15} /> {saved ? 'Print / save PDF' : 'Print draft'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
