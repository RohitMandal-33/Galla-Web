'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  getInvoices,
  getParties,
  getInventoryItems,
  createInvoice,
  markInvoicePaid,
  markInvoiceUnpaid,
  type InvoiceLineInput,
} from '@/lib/queries'
import type { Invoice, Party, InventoryItem } from '@/lib/types'

export type { InvoiceLineInput }

export function useInvoicesViewModel() {
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [parties, setParties] = useState<Party[]>([])
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loadError, setLoadError] = useState(false)

  const reload = useCallback(async () => {
    try {
      const [invs, ps, items] = await Promise.all([getInvoices(), getParties(), getInventoryItems()])
      setInvoices(invs)
      setParties(ps)
      setInventoryItems(items)
      setLoadError(false)
    } catch (e) {
      if (process.env.NODE_ENV === 'development') console.error(e)
      setLoadError(true)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    reload()

    const handleSync = () => reload()
    window.addEventListener('galla-sync', handleSync)
    window.addEventListener('galla-demo-data-changed', handleSync)

    return () => {
      window.removeEventListener('galla-sync', handleSync)
      window.removeEventListener('galla-demo-data-changed', handleSync)
    }
  }, [reload])

  const handleCreateInvoice = async (params: {
    partyId?: string | null
    issueDate: string
    dueDate?: string | null
    taxRatePct: number
    notes?: string | null
    lines: InvoiceLineInput[]
    isPaidNow?: boolean
  }) => {
    setError(null)
    setSaving(true)
    try {
      const party = params.partyId ? parties.find(p => p.id === params.partyId) : null
      const inv = await createInvoice({
        ...params,
        partyName: party?.name ?? null,
      })
      setInvoices(prev => [inv, ...prev])
      return inv
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Failed to save invoice'
      setError(msg)
      reload() // the invoice may have been saved even if recording its payment failed
      throw e
    } finally {
      setSaving(false)
    }
  }

  // Marking paid records the payment as cash in; marking unpaid removes it again
  const setPaid = async (invoiceId: string, paid: boolean) => {
    const inv = invoices.find(i => i.id === invoiceId)
    if (!inv) return
    setError(null)
    setSaving(true)
    try {
      const updated = paid ? await markInvoicePaid(inv) : await markInvoiceUnpaid(inv)
      setInvoices(prev => prev.map(i => i.id === invoiceId ? updated : i))
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Could not update the invoice')
    } finally {
      setSaving(false)
    }
  }
  const handleMarkPaid = (invoiceId: string) => setPaid(invoiceId, true)
  const handleMarkUnpaid = (invoiceId: string) => setPaid(invoiceId, false)

  return {
    invoices,
    parties,
    inventoryItems,
    loading,
    saving,
    error,
    loadError,
    setError,
    handleCreateInvoice,
    handleMarkPaid,
    handleMarkUnpaid,
    reload,
  }
}