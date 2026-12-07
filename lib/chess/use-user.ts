'use client'
import { useEffect, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { sb } from './api'

/** Current signed-in user (undefined while loading, null when signed out). */
export function useUser(): User | null | undefined {
  const [user, setUser] = useState<User | null | undefined>(undefined)
  useEffect(() => {
    let alive = true
    sb().auth.getSession().then(({ data }) => { if (alive) setUser(data.session?.user ?? null) })
    const { data: { subscription } } = sb().auth.onAuthStateChange((_e, s) => setUser(s?.user ?? null))
    return () => { alive = false; subscription.unsubscribe() }
  }, [])
  return user
}
