'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { getParties, getPartyTransactions } from '@/lib/queries'
import type { Party, Transaction } from '@/lib/types'

export type KhataFilter = 'all' | 'collect' | 'pay'

export function useKhataViewModel() {
  const [parties, setParties] = useState<Party[]>([])
  // The selection is tracked by party id, never by list position: a realtime sync can
  // insert or reorder parties, and a position would then silently point at someone else.
  const [selectedId, setSelectedId] = useState<string | null>(null)
  // Transactions are stored with the party they belong to, so one party's statement
  // is never shown under another party's name while a fetch is in flight.
  const [txnState, setTxnState] = useState<{ partyId: string; txns: Transaction[] } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [filter, setFilter] = useState<KhataFilter>('all')
  const [search, setSearch] = useState('')

  const reloadParties = useCallback(async () => {
    try {
      setParties(await getParties())
      setError(false)
    } catch (e) {
      if (process.env.NODE_ENV === 'development') console.error(e)
      setError(true)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    reloadParties()

    const handleChange = () => { reloadParties() }
    window.addEventListener('galla-demo-data-changed', handleChange)
    window.addEventListener('galla-sync', handleChange)
    return () => {
      window.removeEventListener('galla-demo-data-changed', handleChange)
      window.removeEventListener('galla-sync', handleChange)
    }
  }, [reloadParties])

  const filteredParties = useMemo(() => {
    let list = parties
    if (filter === 'collect') list = list.filter(p => p.balance_minor > 0)
    if (filter === 'pay') list = list.filter(p => p.balance_minor < 0)
    if (search) list = list.filter(p => p.name.toLowerCase().includes(search.toLowerCase()))
    return list
  }, [parties, filter, search])

  // Fall back to the first visible party when nothing is selected, or the selected
  // party is filtered out or no longer exists.
  const party: Party | undefined = filteredParties.find(p => p.id === selectedId) ?? filteredParties[0]
  const partyId = party?.id

  // Refetch the statement when the party changes, and whenever the party list
  // reloads (a sync or a new entry may have added transactions).
  useEffect(() => {
    if (!partyId) return
    let cancelled = false
    getPartyTransactions(partyId)
      .then(txns => { if (!cancelled) setTxnState({ partyId, txns }) })
      .catch(e => {
        if (cancelled) return
        if (process.env.NODE_ENV === 'development') console.error(e)
        setError(true)
      })
    return () => { cancelled = true }
  }, [partyId, parties])

  const partyTxns = partyId && txnState?.partyId === partyId ? txnState.txns : []

  const handlePartyAdded = (newParty: Party) => {
    setParties(prev =>
      [newParty, ...prev.filter(p => p.id !== newParty.id)].sort((a, b) => a.name.localeCompare(b.name))
    )
    setFilter('all')
    setSearch('')
    setSelectedId(newParty.id)
  }

  return {
    parties,
    setSelectedId,
    filter,
    setFilter,
    search,
    setSearch,
    filteredParties,
    party,
    partyTxns,
    loading,
    error,
    reloadParties,
    handlePartyAdded,
  }
}
