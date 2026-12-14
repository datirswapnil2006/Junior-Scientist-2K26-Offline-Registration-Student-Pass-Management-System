import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { isSupabaseConfigured, supabase } from '@/lib/supabase'
import {
  enqueueOfflineItem,
  getAllQueueItems,
  removeQueueItem,
  updateQueueItem,
} from '@/lib/offlineDb'
import type {
  OfflineQueueItem,
  OfflineSchoolPayload,
  OfflineTeamPayload,
  SyncStatus,
} from '@/types/database'
import { useApp } from '@/contexts/AppContext'
import { useToast } from '@/components/ui/toast'

interface SyncContextValue {
  isOnline: boolean
  queueItems: OfflineQueueItem[]
  pendingCount: number
  syncState: SyncStatus
  syncNow: () => Promise<void>
  retryFailed: () => Promise<void>
  queueSchoolOffline: (payload: OfflineSchoolPayload) => Promise<void>
  queueTeamOffline: (payload: OfflineTeamPayload) => Promise<void>
  refreshQueue: () => Promise<void>
}

const SyncContext = createContext<SyncContextValue | null>(null)

export function SyncProvider({ children }: { children: React.ReactNode }) {
  const { user } = useApp()
  const { toast } = useToast()
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  )
  const [queueItems, setQueueItems] = useState<OfflineQueueItem[]>([])
  const [syncState, setSyncState] = useState<SyncStatus>('synced')
  const syncingRef = useRef(false)

  const refreshQueue = useCallback(async () => {
    const items = await getAllQueueItems()
    setQueueItems(items)
    const hasPending = items.some((i) => i.status === 'pending' || i.status === 'failed')
    if (!syncingRef.current) {
      setSyncState(hasPending ? 'pending' : 'synced')
    }
  }, [])

  const syncItem = async (item: OfflineQueueItem): Promise<void> => {
    if (item.type === 'school') {
      const p = item.payload as OfflineSchoolPayload
      if (user) {
        const { error } = await supabase.rpc('register_school_idempotent', {
          p_id: p.id,
          p_school_name: p.school_name,
          p_address: p.address,
          p_city: p.city,
          p_district: p.district,
          p_state: p.state,
          p_pin_code: p.pin_code,
          p_teacher_name: p.teacher_name,
          p_teacher_contact: p.teacher_contact,
          p_teacher_email: p.teacher_email ?? null,
        })
        if (error) throw new Error(error.message)
      } else {
        const { error } = await supabase.rpc('register_school_public', {
          p_id: p.id,
          p_school_name: p.school_name,
          p_address: p.address,
          p_city: p.city,
          p_district: p.district,
          p_state: p.state,
          p_pin_code: p.pin_code,
          p_teacher_name: p.teacher_name,
          p_teacher_contact: p.teacher_contact,
          p_teacher_email: p.teacher_email ?? null,
          p_submitted_by_name: p.submitted_by_name ?? null,
          p_submitted_by_phone: p.submitted_by_phone ?? null,
        })
        if (error) throw new Error(error.message)
      }
    } else if (item.type === 'team') {
      const p = item.payload as OfflineTeamPayload
      const rpcName = user ? 'register_team_with_students' : 'register_team_public'
      const { error } = await supabase.rpc(rpcName, {
        p_team_id: p.id,
        p_school_id: p.school_id,
        p_group_name: p.group_name,
        p_project_title: p.project_title,
        p_students: p.students,
        p_payment_status: p.payment_status ?? 'unpaid',
      })
      if (error) throw new Error(error.message)
    }
  }

  const syncNow = useCallback(async () => {
    if (syncingRef.current || !navigator.onLine || !isSupabaseConfigured) return
    const items = await getAllQueueItems()
    const pending = items.filter((i) => i.status === 'pending' || i.status === 'failed')
    if (pending.length === 0) {
      setSyncState('synced')
      return
    }

    syncingRef.current = true
    setSyncState('syncing')

    // Process schools before teams so foreign keys exist
    const ordered = [
      ...pending.filter((i) => i.type === 'school'),
      ...pending.filter((i) => i.type === 'team'),
    ]

    let syncedCount = 0
    let failedCount = 0

    for (const item of ordered) {
      try {
        await updateQueueItem({ ...item, status: 'syncing', error: undefined })
        setQueueItems(await getAllQueueItems())
        await syncItem(item)
        await removeQueueItem(item.id)
        syncedCount++
      } catch (err) {
        failedCount++
        await updateQueueItem({
          ...item,
          status: 'failed',
          attempts: item.attempts + 1,
          error: err instanceof Error ? err.message : 'Sync failed',
        })
      }
    }

    const remaining = await getAllQueueItems()
    setQueueItems(remaining)
    syncingRef.current = false
    setSyncState(remaining.length > 0 ? 'pending' : 'synced')

    if (syncedCount > 0) {
      toast({
        type: 'success',
        title: `Synchronized ${syncedCount} offline record${syncedCount > 1 ? 's' : ''}`,
        description: failedCount > 0 ? `${failedCount} record(s) failed and need retry.` : undefined,
      })
    } else if (failedCount > 0) {
      toast({
        type: 'error',
        title: 'Offline sync encountered errors',
        description: `${failedCount} record(s) failed to sync. Check details and retry.`,
      })
    }
  }, [user, toast])

  const retryFailed = useCallback(async () => {
    const items = await getAllQueueItems()
    for (const item of items) {
      if (item.status === 'failed') {
        await updateQueueItem({ ...item, status: 'pending', error: undefined })
      }
    }
    await refreshQueue()
    await syncNow()
  }, [refreshQueue, syncNow])

  const queueSchoolOffline = useCallback(
    async (payload: OfflineSchoolPayload) => {
      const now = new Date().toISOString()
      await enqueueOfflineItem({
        id: payload.id,
        type: 'school',
        payload,
        status: 'pending',
        attempts: 0,
        created_at: now,
        updated_at: now,
      })
      await refreshQueue()
    },
    [refreshQueue]
  )

  const queueTeamOffline = useCallback(
    async (payload: OfflineTeamPayload) => {
      const now = new Date().toISOString()
      await enqueueOfflineItem({
        id: payload.id,
        type: 'team',
        payload,
        status: 'pending',
        attempts: 0,
        created_at: now,
        updated_at: now,
      })
      await refreshQueue()
    },
    [refreshQueue]
  )

  useEffect(() => {
    refreshQueue()
  }, [refreshQueue])

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true)
      syncNow()
    }
    const handleOffline = () => {
      setIsOnline(false)
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [syncNow])

  // Attempt auto-sync on user login if online
  useEffect(() => {
    if (user && isOnline) {
      syncNow()
    }
  }, [user, isOnline, syncNow])

  const pendingCount = queueItems.filter((i) => i.status !== 'synced').length

  return (
    <SyncContext.Provider
      value={{
        isOnline,
        queueItems,
        pendingCount,
        syncState,
        syncNow,
        retryFailed,
        queueSchoolOffline,
        queueTeamOffline,
        refreshQueue,
      }}
    >
      {children}
    </SyncContext.Provider>
  )
}

export function useSync() {
  const ctx = useContext(SyncContext)
  if (!ctx) throw new Error('useSync must be used within SyncProvider')
  return ctx
}
