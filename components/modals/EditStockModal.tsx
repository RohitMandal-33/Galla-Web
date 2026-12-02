'use client'

import { useEffect, useRef, useState } from 'react'
import { Minus, Plus, X } from 'lucide-react'
import { updateInventoryItem } from '@/lib/queries'
import { parseAmountToMinor } from '@/lib/ledger'
import type { InventoryItem } from '@/lib/types'

/** Update an item's stock count (e.g. after a delivery or a count), alert level and prices. */
export function EditStockModal({
  item,
  close,
  onSaved,
  currency = 'NPR',
}: {
  item: InventoryItem
  close: () => void
  onSaved: () => void
  currency?: string
}) {
  const [quantity, setQuantity] = useState(String(item.current_quantity))
  const [threshold, setThreshold] = useState(String(item.low_stock_threshold))
  const [cost, setCost] = useState((item.cost_price_minor / 100).toString())
  const [sale, setSale] = useState((item.sale_price_minor / 100).toString())
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const qtyRef = useRef<HTMLInputElement>(null)

  useEffect(() => { qtyRef.current?.select() }, [])
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [close])

  const step = (by: number) => {
    const n = Number(quantity)
    setQuantity(String(Math.max(0, (Number.isFinite(n) ? n : 0) + by)))
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    const qty = Number(quantity)
    const alertAt = Number(threshold)
    const costMinor = cost.trim() === '0' ? 0 : parseAmountToMinor(cost)
    const saleMinor = sale.trim() === '0' ? 0 : parseAmountToMinor(sale)
    if (quantity.trim() === '' || !Number.isFinite(qty) || qty < 0) { setError('Enter the stock you have now (0 or more).'); return }
    if (threshold.trim() === '' || !Number.isFinite(alertAt) || alertAt < 0) { setError('Enter a low-stock alert level (0 or more).'); return }
    if (costMinor === null || saleMinor === null) { setError('Enter prices like 120 or 120.50.'); return }

    setSaving(true)
    setError(null)
    try {
      await updateInventoryItem(item.id, {
        current_quantity: qty,
        low_stock_threshold: alertAt,
        cost_price_minor: costMinor,
        sale_price_minor: saleMinor,
      })
      onSaved()
      close()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update the item.')
      setSaving(false)
    }
  }

  return (
    <div className="modal-backdrop" onClick={close} role="presentation">
      <div className="quick-modal" onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="edit-stock-title">
        <div className="modal-head">
          <div>
            <span className="eyebrow">Update stock</span>
            <h2 id="edit-stock-title">{item.name}</h2>
          </div>
          <button className="icon-button" onClick={close} aria-label="Close" type="button"><X size={18} /></button>
        </div>

        {error && <div className="auth-error" role="alert" style={{ marginBottom: '14px' }}>{error}</div>}

        <form onSubmit={handleSave} noValidate>
          <label>
            Stock now ({item.unit})
            <div className="stepper">
              <button type="button" onClick={() => step(-1)} aria-label="One less"><Minus size={16} /></button>
              <input ref={qtyRef} inputMode="decimal" value={quantity} onChange={e => setQuantity(e.target.value)} disabled={saving} />
              <button type="button" onClick={() => step(1)} aria-label="One more"><Plus size={16} /></button>
            </div>
          </label>
          <label>
            Alert me when stock falls to
            <input inputMode="decimal" value={threshold} onChange={e => setThreshold(e.target.value)} disabled={saving} />
          </label>
          <div className="form-pair">
            <label>
              Cost price ({currency})
              <input inputMode="decimal" value={cost} onChange={e => setCost(e.target.value)} disabled={saving} />
            </label>
            <label>
              Sale price ({currency})
              <input inputMode="decimal" value={sale} onChange={e => setSale(e.target.value)} disabled={saving} />
            </label>
          </div>
          <button type="submit" className="primary-button full-button" disabled={saving} style={{ marginTop: '8px' }}>
            {saving ? 'Saving…' : 'Save changes'}
          </button>
        </form>
      </div>
    </div>
  )
}
