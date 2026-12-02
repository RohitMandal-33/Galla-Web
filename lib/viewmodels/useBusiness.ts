'use client'

import { useEffect, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { getBusiness } from '@/lib/queries'
import type { Business } from '@/lib/types'

export function useBusinessViewModel(user: User | null) {
  const [business, setBusiness] = useState<Business | null>(null)
  const userId = user?.id

  useEffect(() => {
    let cancelled = false
    const load = () => {
      getBusiness(userId)
        .then(b => { if (!cancelled) setBusiness(b) })
        .catch(err => { if (process.env.NODE_ENV === 'development') console.error(err) })
    }
    load()
    // Profile edits from Settings, another tab or the mobile app
    window.addEventListener('galla-demo-data-changed', load)
    window.addEventListener('galla-sync', load)
    return () => {
      cancelled = true
      window.removeEventListener('galla-demo-data-changed', load)
      window.removeEventListener('galla-sync', load)
    }
  }, [userId])

  return { business, setBusiness }
}
