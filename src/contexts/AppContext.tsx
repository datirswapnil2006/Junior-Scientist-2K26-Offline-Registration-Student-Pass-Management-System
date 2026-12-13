import React, { createContext, useCallback, useContext, useEffect, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { isSupabaseConfigured, supabase } from '@/lib/supabase'
import type { EventSettings, Profile } from '@/types/database'

const DEFAULT_SETTINGS: EventSettings = {
  id: 1,
  event_title: 'Junior Scientist 2K26',
  event_subtitle: 'A National Level Project Competition',
  system_subtitle: 'Offline Registration & Student Pass Management System',
  organizer_name: 'Prof. Ram Meghe Institute of Technology and Research, Badnera-Amravati',
  event_date: '2026-02-28',
  venue: 'PRMIT&R Campus, Badnera-Amravati, Maharashtra',
  logo_url: '/college-logo.jpg',
  pass_prefix: 'JS26',
  updated_at: new Date().toISOString(),
}

const SETTINGS_CACHE_KEY = 'js26_event_settings_cache'

interface AppContextValue {
  user: User | null
  profile: Profile | null
  settings: EventSettings
  loading: boolean
  isAdmin: boolean
  refreshProfile: () => Promise<void>
  refreshSettings: () => Promise<void>
  signOut: () => Promise<void>
}

const AppContext = createContext<AppContextValue | null>(null)

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [settings, setSettings] = useState<EventSettings>(() => {
    try {
      const cached = localStorage.getItem(SETTINGS_CACHE_KEY)
      return cached ? (JSON.parse(cached) as EventSettings) : DEFAULT_SETTINGS
    } catch {
      return DEFAULT_SETTINGS
    }
  })
  const [loading, setLoading] = useState(true)

  const fetchProfile = useCallback(async (uid: string) => {
    if (!isSupabaseConfigured) return
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', uid)
      .single()
    if (!error && data) {
      setProfile(data as Profile)
      try {
        localStorage.setItem('js26_profile_cache', JSON.stringify(data))
      } catch {
        // ignore storage quota errors
      }
    } else if (!navigator.onLine) {
      try {
        const cached = localStorage.getItem('js26_profile_cache')
        if (cached) setProfile(JSON.parse(cached) as Profile)
      } catch {
        // ignore
      }
    }
  }, [])

  const refreshSettings = useCallback(async () => {
    if (!isSupabaseConfigured) return
    const { data, error } = await supabase
      .from('event_settings')
      .select('*')
      .eq('id', 1)
      .single()
    if (!error && data) {
      const raw = data as EventSettings
      const s: EventSettings = {
        ...raw,
        logo_url: raw.logo_url || '/college-logo.jpg',
      }
      setSettings(s)
      try {
        localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(s))
      } catch {
        // ignore
      }
    }
  }, [])

  const refreshProfile = useCallback(async () => {
    if (user) await fetchProfile(user.id)
  }, [user, fetchProfile])

  useEffect(() => {
    let active = true

    async function init() {
      if (!isSupabaseConfigured) {
        if (active) setLoading(false)
        return
      }
      const { data: { session } } = await supabase.auth.getSession()
      if (active) {
        setUser(session?.user ?? null)
        if (session?.user) {
          await fetchProfile(session.user.id)
        }
        await refreshSettings()
        setLoading(false)
      }
    }

    init()

    if (!isSupabaseConfigured) return

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
      setUser(session?.user ?? null)
      if (session?.user) {
        await fetchProfile(session.user.id)
      } else {
        setProfile(null)
      }
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [fetchProfile, refreshSettings])

  const signOut = useCallback(async () => {
    await supabase.auth.signOut()
    setUser(null)
    setProfile(null)
    localStorage.removeItem('js26_profile_cache')
  }, [])

  return (
    <AppContext.Provider
      value={{
        user,
        profile,
        settings,
        loading,
        isAdmin: profile?.role === 'admin',
        refreshProfile,
        refreshSettings,
        signOut,
      }}
    >
      {children}
    </AppContext.Provider>
  )
}

export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used within AppProvider')
  return ctx
}
