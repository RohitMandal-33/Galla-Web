'use client'

import { useCallback, useEffect, useState } from 'react'
import { getReportData, type ReportData } from '@/lib/queries'

export type ReportPeriod = 'today' | '7d' | '30d' | 'month'

export const PERIOD_LABELS: Record<ReportPeriod, string> = {
  today: 'Today',
  '7d': 'Last 7 days',
  '30d': 'Last 30 days',
  month: 'This month',
}

function periodDates(period: ReportPeriod): { start: Date; end: Date } {
  const end = new Date()
  end.setHours(23, 59, 59, 999)
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  if (period === '7d') start.setDate(start.getDate() - 6)
  if (period === '30d') start.setDate(start.getDate() - 29)
  if (period === 'month') start.setDate(1)
  return { start, end }
}

export function useReportsViewModel() {
  const [period, setPeriod] = useState<ReportPeriod>('30d')
  const [data, setData] = useState<ReportData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const { start, end } = periodDates(period)
      setData(await getReportData(start, end))
      setError(false)
    } catch (e) {
      if (process.env.NODE_ENV === 'development') console.error(e)
      setError(true)
    } finally {
      setLoading(false)
    }
  }, [period])

  useEffect(() => {
    load()
    const handleSync = () => { load() }
    window.addEventListener('galla-sync', handleSync)
    window.addEventListener('galla-demo-data-changed', handleSync)
    return () => {
      window.removeEventListener('galla-sync', handleSync)
      window.removeEventListener('galla-demo-data-changed', handleSync)
    }
  }, [load])

  return { period, setPeriod, data, loading, error, reload: load, periodLabel: PERIOD_LABELS[period] }
}
