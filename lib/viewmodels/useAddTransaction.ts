'use client'

import { useEffect, useState } from 'react'
import { addTransaction, getParties, getPartyTransactions, getRecentTransactions } from '@/lib/queries'
import { CATEGORY, parseAmountToMinor } from '@/lib/ledger'
import type { Party, Transaction } from '@/lib/types'

export type TxnType = 'sale' | 'expense' | 'receive' | 'paid' | 'invoice'

/**
 * What each type records. `receive` and `paid` settle a khata balance (see lib/ledger);
 * `sale` and `expense` can be on credit, which needs a party to owe or be owed.
 */
const TYPE_META: Record<Exclude<TxnType, 'invoice'>, { direction: 'money_in' | 'money_out'; category: string; canBeCredit: boolean; needsParty: boolean }> = {
  sale:    { direction: 'money_in',  category: CATEGORY.SALES,            canBeCredit: true,  needsParty: false },
  expense: { direction: 'money_out', category: CATEGORY.EXPENSE,          canBeCredit: true,  needsParty: false },
  receive: { direction: 'money_in',  category: CATEGORY.PAYMENT_RECEIVED, canBeCredit: false, needsParty: true },
  paid:    { direction: 'money_out', category: CATEGORY.PAYMENT_MADE,     canBeCredit: false, needsParty: true },
}

export function useAddTransactionViewModel(currency: string, onSaved: () => void, close: () => void) {
  const [txnType, setTxnType]   = useState<TxnType | null>(null)
  const [amountStr, setAmountStr] = useState('')
  const [note, setNote]         = useState('')
  const [isCredit, setIsCredit] = useState(false)
  const [saving, setSaving]     = useState(false)
  const [error, setError]       = useState<string | null>(null)

  const [parties, setParties]             = useState<Party[]>([])
  const [partyQuery, setPartyQuery]       = useState('')
  const [selectedParty, setSelectedParty] = useState<Party | null>(null)

  const [recentTxns, setRecentTxns]       = useState<Transaction[]>([])
  const [recentLoading, setRecentLoading] = useState(false)

  useEffect(() => {
    getParties().then(setParties).catch(() => setParties([]))
  }, [])

  useEffect(() => {
    let cancelled = false
    setRecentLoading(true)
    const load = selectedParty ? getPartyTransactions(selectedParty.id, 8) : getRecentTransactions(8)
    load
      .then(txns => { if (!cancelled) setRecentTxns(txns) })
      .catch(() => { if (!cancelled) setRecentTxns([]) })
      .finally(() => { if (!cancelled) setRecentLoading(false) })
    return () => { cancelled = true }
  }, [selectedParty])

  const filteredParties = parties.filter(p =>
    !partyQuery || p.name.toLowerCase().includes(partyQuery.toLowerCase())
  )

  const meta = txnType && txnType !== 'invoice' ? TYPE_META[txnType] : null
  const canBeCredit = meta?.canBeCredit ?? false

  const selectType = (t: TxnType) => {
    setTxnType(t)
    setAmountStr('')
    setNote('')
    setError(null)
    if (t !== 'sale' && t !== 'expense') setIsCredit(false)
  }

  const selectParty = (p: Party | null) => {
    setSelectedParty(p)
    setPartyQuery('')
    setError(null)
  }

  const addPartyToSelection = (party: Party) => {
    setParties(current => [party, ...current])
    selectParty(party)
  }

  const save = async () => {
    if (saving) return
    if (!meta) { setError('Choose a transaction type'); return }
    const amountMinor = parseAmountToMinor(amountStr)
    if (amountMinor === null) { setError('Enter an amount greater than zero, like 250 or 250.50.'); return }
    const credit = canBeCredit && isCredit
    if ((meta.needsParty || credit) && !selectedParty) {
      setError(credit ? 'Choose who this credit is with, so it goes on their khata.' : 'Choose the party this payment is with.')
      return
    }

    setSaving(true)
    setError(null)
    try {
      await addTransaction({
        direction: meta.direction,
        amountMinor,
        note: note || null,
        category: meta.category,
        partyId: selectedParty?.id ?? null,
        isCredit: credit,
      })
      onSaved()
      close()
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  // Escape closes; Enter saves, except on buttons and inside the party picker
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
      if (e.key !== 'Enter' || !txnType) return
      const target = e.target as HTMLElement | null
      if (target?.closest('button, [data-enter-ignore]')) return
      save()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [amountStr, note, txnType, selectedParty, isCredit, saving]) // eslint-disable-line react-hooks/exhaustive-deps

  return {
    txnType, setTxnType: selectType,
    amountStr, setAmountStr: (v: string) => { setAmountStr(v); setError(null) },
    note, setNote,
    isCredit, setIsCredit, canBeCredit,
    needsParty: meta?.needsParty ?? false,
    saving, error,
    save,
    parties: filteredParties,
    partyQuery, setPartyQuery,
    selectedParty, selectParty,
    addPartyToSelection,
    recentTxns, recentLoading,
    currency,
  }
}
