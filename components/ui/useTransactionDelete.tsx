'use client'

import { useEffect, useRef, useState } from 'react'
import { deleteTransaction, restoreTransaction } from '@/lib/queries'
import { formatMoney } from '@/lib/format'
import type { Transaction } from '@/lib/types'

const TOAST_MS = 7000

type Toast = { kind: 'deleted'; txn: Transaction } | { kind: 'error'; message: string }

/**
 * Delete a transaction with an "Undo" toast instead of a confirm dialog: one tap to fix
 * a wrong entry, one tap to bring it back. Reverses (and restores) the khata balance too.
 */
export function useTransactionDelete(currency: string) {
  const [toast, setToast] = useState<Toast | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const show = (t: Toast) => {
    clearTimeout(timer.current)
    setToast(t)
    timer.current = setTimeout(() => setToast(null), TOAST_MS)
  }
  useEffect(() => () => clearTimeout(timer.current), [])

  const refresh = () => window.dispatchEvent(new Event('galla-sync'))

  const remove = async (txn: Transaction) => {
    try {
      await deleteTransaction(txn)
      refresh()
      show({ kind: 'deleted', txn })
    } catch (e) {
      show({ kind: 'error', message: e instanceof Error ? e.message : 'Could not delete the entry.' })
    }
  }

  const undo = async () => {
    if (toast?.kind !== 'deleted') return
    const txn = toast.txn
    setToast(null)
    try {
      await restoreTransaction(txn)
      refresh()
    } catch (e) {
      show({ kind: 'error', message: e instanceof Error ? e.message : 'Could not restore the entry.' })
    }
  }

  const element = toast && (
    <div className={`undo-toast${toast.kind === 'error' ? ' error' : ''}`} role={toast.kind === 'error' ? 'alert' : 'status'}>
      <span>
        {toast.kind === 'deleted'
          ? `Deleted ${formatMoney(toast.txn.amount_minor, currency)}${toast.txn.note ? ` · ${toast.txn.note}` : ''}`
          : toast.message}
      </span>
      {toast.kind === 'deleted' && <button type="button" onClick={undo}>Undo</button>}
      <button type="button" className="undo-toast-close" aria-label="Dismiss" onClick={() => setToast(null)}>×</button>
    </div>
  )

  return { remove, element }
}
