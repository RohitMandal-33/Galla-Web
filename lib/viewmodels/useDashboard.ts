'use client'

import { useCallback, useEffect, useState } from 'react'
import { getDashboardKPIs, getRecentTransactions, getChartData, type DashboardKPIs } from '@/lib/queries'
import type { ChartData } from '@/lib/queries'
import type { Transaction } from '@/lib/types'

export type ChartRange = 7 | 30

const RECENT_COLLAPSED = 12
const RECENT_EXPANDED = 100

export function useDashboardViewModel(currency: string) {
  const [kpis, setKpis] = useState<DashboardKPIs | null>(null)
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [chartData, setChartData] = useState<ChartData | null>(null)
  const [range, setRange] = useState<ChartRange>(30)
  const [showAll, setShowAll] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)

  const load = useCallback(async () => {
    try {
      const [k, t, c] = await Promise.all([
        getDashboardKPIs(currency),
        getRecentTransactions(showAll ? RECENT_EXPANDED : RECENT_COLLAPSED + 1),
        getChartData(range),
      ])
      setKpis(k)
      setTransactions(t)
      setChartData(c)
      setError(false)
    } catch (e) {
      if (process.env.NODE_ENV === 'development') console.error(e)
      setError(true)
    } finally {
      setLoading(false)
    }
  }, [currency, range, showAll])

  useEffect(() => {
    load()
    const handleChange = () => { load() }
    window.addEventListener('galla-demo-data-changed', handleChange)
    window.addEventListener('galla-sync', handleChange)
    return () => {
      window.removeEventListener('galla-demo-data-changed', handleChange)
      window.removeEventListener('galla-sync', handleChange)
    }
  }, [load])

  return {
    kpis,
    // One extra row is fetched when collapsed, just to know whether "Show more" is needed
    transactions: showAll ? transactions : transactions.slice(0, RECENT_COLLAPSED),
    hasMore: !showAll && transactions.length > RECENT_COLLAPSED,
    showAll, setShowAll,
    chartData, range, setRange,
    loading, error, reload: load,
  }
}
