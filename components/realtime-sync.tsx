'use client'

import { useEffect } from 'react'
import { createClient } from '@/lib/supabase'
import { isDemoMode } from '@/lib/demo'

const TABLES: { table: string; column: string }[] = [
  { table: 'transactions', column: 'business_id' },
  { table: 'parties', column: 'business_id' },
  { table: 'inventory_items', column: 'business_id' },
  { table: 'invoices', column: 'business_id' },
  { table: 'reconciliations', column: 'business_id' },
  { table: 'businesses', column: 'id' },
]

/**
 * The app's one realtime subscription. Any change to this business's rows (from this tab,
 * another tab or the mobile app) fires a single debounced 'galla-sync' window event, which
 * every viewmodel listens for and reloads on.
 */
export function RealtimeSync({ userId }: { userId: string | null | undefined }) {
  useEffect(() => {
    if (!userId || isDemoMode()) return

    const supabase = createClient()
    let timer: ReturnType<typeof setTimeout> | undefined
    // One write often touches two tables (a transaction and a balance): reload once
    const notify = () => {
      clearTimeout(timer)
      timer = setTimeout(() => window.dispatchEvent(new Event('galla-sync')), 250)
    }

    let channel = supabase.channel(`galla_web_live_sync_${userId}`)
    for (const { table, column } of TABLES) {
      channel = channel.on('postgres_changes', { event: '*', schema: 'public', table, filter: `${column}=eq.${userId}` }, notify)
    }
    channel.subscribe()

    return () => {
      clearTimeout(timer)
      supabase.removeChannel(channel)
    }
  }, [userId])

  return null
}
