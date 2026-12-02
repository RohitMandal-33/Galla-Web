'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { getInventoryItems } from '@/lib/queries'
import type { InventoryItem } from '@/lib/types'

export function useStockViewModel() {
  const [items, setItems] = useState<InventoryItem[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [filterLow, setFilterLow] = useState(false)
  const [error, setError] = useState(false)

  const reload = useCallback(async () => {
    try {
      setItems(await getInventoryItems())
      setError(false)
    } catch (e) {
      if (process.env.NODE_ENV === 'development') console.error(e)
      setError(true)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    reload()
    const handleDemoChange = () => { reload() }
    window.addEventListener('galla-demo-data-changed', handleDemoChange)
    window.addEventListener('galla-sync', handleDemoChange)

    return () => {
      window.removeEventListener('galla-demo-data-changed', handleDemoChange)
      window.removeEventListener('galla-sync', handleDemoChange)
    }
  }, [reload])

  const filtered = useMemo(() => {
    let list = items
    if (filterLow) list = list.filter(i => i.current_quantity <= i.low_stock_threshold)
    if (search) list = list.filter(i => i.name.toLowerCase().includes(search.toLowerCase()))
    return list
  }, [items, search, filterLow])

  // Stock is valued at cost price (what it cost you), the standard for inventory
  const totalValue = items.reduce((s, i) => s + Math.round(i.current_quantity * i.cost_price_minor), 0)
  const lowCount = items.filter(i => i.current_quantity <= i.low_stock_threshold && i.current_quantity > 0).length
  const outCount = items.filter(i => i.current_quantity <= 0).length

  const handleItemAdded = (newItem: InventoryItem) => {
    setItems(prev => [...prev, newItem].sort((a, b) => a.name.localeCompare(b.name)))
  }

  return { items, loading, error, reload, search, setSearch, filterLow, setFilterLow, filtered, totalValue, lowCount, outCount, handleItemAdded }
}