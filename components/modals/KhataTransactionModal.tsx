'use client'

import { useEffect, useRef, useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, X } from 'lucide-react'
import { addKhataTransaction, type KhataEntryKind } from '@/lib/queries'
import { parseAmountToMinor } from '@/lib/ledger'

interface KhataTransactionModalProps {
  partyId: string
  partyName: string
  mode: KhataEntryKind
  close: () => void
  onSaved: () => void
  currency?: string
}

export function KhataTransactionModal({
  partyId,
  partyName,
  mode,
  close,
  onSaved,
  currency = 'NPR',
}: KhataTransactionModalProps) {
  const [amountStr, setAmountStr] = useState('')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const amountRef = useRef<HTMLInputElement>(null)

  useEffect(() => { amountRef.current?.focus() }, [])

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [close])

  // Entries that add to the balance (amber) vs. ones that settle it (green)
  const COPY: Record<KhataEntryKind, { title: string; banner: string; confirm: string; placeholder: string; adds: boolean }> = {
    udhaar:   { title: 'Give udhaar', banner: 'Sale on credit: they will owe you more', confirm: 'Confirm udhaar', placeholder: 'e.g. Goods given on credit', adds: true },
    payment:  { title: 'Receive payment', banner: 'Cash received: they will owe you less', confirm: 'Confirm payment', placeholder: 'e.g. Paid via eSewa', adds: false },
    purchase: { title: 'Bought on credit', banner: 'Purchase on credit: you will owe them more', confirm: 'Confirm purchase', placeholder: 'e.g. 5 bags of rice', adds: true },
    pay:      { title: 'Pay them', banner: 'Cash paid: you will owe them less', confirm: 'Confirm payment', placeholder: 'e.g. Paid via bank transfer', adds: false },
  }
  const copy = COPY[mode]
  const isUdhaar = copy.adds

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    setError(null)

    const amountMinor = parseAmountToMinor(amountStr)
    if (amountMinor === null) {
      setError('Enter an amount greater than zero, like 250 or 250.50.')
      amountRef.current?.focus()
      return
    }

    try {
      setSaving(true)
      await addKhataTransaction({ partyId, kind: mode, amountMinor, note })
      onSaved()
      close()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Transaction failed. Please try again.')
      setSaving(false)
    }
  }

  return (
    <div className="modal-backdrop" onClick={close} role="presentation">
      <div
        className="quick-modal"
        onClick={e => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="khata-txn-title"
      >
        <div className="modal-head">
          <div>
            <span className="eyebrow">{partyName}</span>
            <h2 id="khata-txn-title">
              {copy.title}
            </h2>
          </div>
          <button className="icon-button" onClick={close} aria-label="Close" type="button">
            <X size={18} />
          </button>
        </div>

        {/* Mode indicator */}
        <div className={`khata-txn-banner ${isUdhaar ? 'udhaar' : 'payment'}`}>
          {isUdhaar ? <ArrowUpRight size={15} /> : <ArrowDownLeft size={15} />} {copy.banner}
        </div>

        {error && (
          <div className="auth-error" style={{ marginBottom: '14px' }} role="alert">{error}</div>
        )}

        <form onSubmit={handleSave} noValidate>
          <label>
            Amount ({currency}) *
            <div className="input-currency-wrapper">
              <span className="currency-prefix">{currency}</span>
              <input
                ref={amountRef}
                type="text"
                inputMode="decimal"
                autoComplete="off"
                aria-label={`Amount in ${currency}`}
                placeholder="0.00"
                value={amountStr}
                onChange={e => setAmountStr(e.target.value)}
                disabled={saving}
                style={{ paddingLeft: '48px' }}
                required
              />
            </div>
          </label>

          <label>
            Note (optional)
            <input
              type="text"
              placeholder={copy.placeholder}
              value={note}
              onChange={e => setNote(e.target.value)}
              disabled={saving}
            />
          </label>

          <button
            type="submit"
            className={isUdhaar ? 'primary-button full-button amber-solid-button' : 'primary-button full-button'}
            disabled={saving}
            style={{ marginTop: '8px' }}
          >
            {saving
              ? 'Saving…'
              : isUdhaar
                ? <><ArrowUpRight size={15} /> {copy.confirm}</>
                : <><ArrowDownLeft size={15} /> {copy.confirm}</>
            }
          </button>
        </form>

        <span className="modal-hint">Press Enter to confirm · Esc to cancel</span>
      </div>
    </div>
  )
}
