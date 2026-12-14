import { useCallback, useEffect, useState } from 'react'
import { isSupabaseConfigured, supabase } from '@/lib/supabase'
import {
  cacheSchools,
  cacheStudents,
  cacheTeams,
  getCachedSchools,
  getCachedStudents,
  getCachedTeams,
} from '@/lib/offlineDb'
import { useSync } from '@/contexts/SyncContext'
import { useApp } from '@/contexts/AppContext'
import type {
  AuditLog,
  OfflineSchoolPayload,
  OfflineTeamPayload,
  Profile,
  School,
  Student,
  Team,
} from '@/types/database'

export interface RegistrationDataset {
  schools: School[]
  teams: Team[]
  students: Student[]
  coordinators: Profile[]
  auditLogs: AuditLog[]
  loading: boolean
  error: string | null
  reload: () => Promise<void>
}

export function useRegistrationData(): RegistrationDataset {
  const { user, profile, isAdmin } = useApp()
  const { queueItems, isOnline } = useSync()

  const [schools, setSchools] = useState<School[]>([])
  const [teams, setTeams] = useState<Team[]>([])
  const [students, setStudents] = useState<Student[]>([])
  const [coordinators, setCoordinators] = useState<Profile[]>([])
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    if (!user || !isSupabaseConfigured) {
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)

    try {
      let fetchedSchools: School[] = []
      let fetchedTeams: Team[] = []
      let fetchedStudents: Student[] = []

      if (isOnline) {
        const [schoolsRes, teamsRes, studentsRes] = await Promise.all([
          supabase
            .from('schools')
            .select('*, coordinator:profiles!schools_coordinator_id_fkey(full_name, email)')
            .order('created_at', { ascending: false }),
          supabase
            .from('teams')
            .select('*, school:schools(id, school_code, school_name, teacher_name, teacher_contact, coordinator_id)')
            .order('created_at', { ascending: false }),
          supabase
            .from('students')
            .select('*, pass:passes(*), team:teams(id, team_code, group_name, project_title, school_id, coordinator_id, payment_status, fee_amount, school:schools(id, school_code, school_name, teacher_name, teacher_contact, coordinator_id, coordinator:profiles!schools_coordinator_id_fkey(full_name, email)))')
            .order('created_at', { ascending: false }),
        ])

        if (schoolsRes.error) throw schoolsRes.error
        if (teamsRes.error) throw teamsRes.error
        if (studentsRes.error) throw studentsRes.error

        fetchedSchools = (schoolsRes.data ?? []) as School[]
        fetchedTeams = (teamsRes.data ?? []) as Team[]
        fetchedStudents = (studentsRes.data ?? []).map((st: any) => ({
          ...st,
          pass: Array.isArray(st.pass) ? st.pass[0] ?? null : st.pass ?? null,
        })) as Student[]

        // Cache for offline use
        await Promise.all([
          cacheSchools(fetchedSchools),
          cacheTeams(fetchedTeams),
          cacheStudents(fetchedStudents),
        ])

        if (isAdmin) {
          const [coordRes, auditRes] = await Promise.all([
            supabase.from('profiles').select('*').order('created_at', { ascending: false }),
            supabase
              .from('audit_logs')
              .select('*, user:profiles(full_name, email)')
              .order('created_at', { ascending: false })
              .limit(50),
          ])
          if (!coordRes.error && coordRes.data) {
            setCoordinators(coordRes.data as Profile[])
          }
          if (!auditRes.error && auditRes.data) {
            setAuditLogs(auditRes.data as AuditLog[])
          }
        }
      } else {
        fetchedSchools = await getCachedSchools()
        fetchedTeams = await getCachedTeams()
        fetchedStudents = await getCachedStudents()
      }

      // Merge offline queued schools & teams so user sees them immediately
      const offlineSchools: School[] = queueItems
        .filter((q) => q.type === 'school')
        .map((q) => {
          const p = q.payload as OfflineSchoolPayload
          return {
            id: p.id,
            school_code: 'OFFLINE-PENDING',
            school_name: p.school_name,
            address: p.address,
            city: p.city,
            district: p.district,
            state: p.state,
            pin_code: p.pin_code,
            teacher_name: p.teacher_name,
            teacher_contact: p.teacher_contact,
            teacher_email: p.teacher_email ?? null,
            coordinator_id: user.id,
            distribution_status: 'pending',
            created_at: q.created_at,
            updated_at: q.updated_at,
            coordinator: profile ? { full_name: profile.full_name, email: profile.email } : null,
            sync_status: q.status,
          }
        })

      const offlineTeams: Team[] = queueItems
        .filter((q) => q.type === 'team')
        .map((q) => {
          const p = q.payload as OfflineTeamPayload
          const matchedSchool = [...offlineSchools, ...fetchedSchools].find((s) => s.id === p.school_id) ?? null
          return {
            id: p.id,
            team_code: 'OFFLINE-PENDING',
            school_id: p.school_id,
            group_name: p.group_name,
            project_title: p.project_title,
            coordinator_id: user.id,
            payment_status: p.payment_status ?? 'unpaid',
            fee_amount: p.students.length * 100,
            created_at: q.created_at,
            updated_at: q.updated_at,
            school: matchedSchool,
            sync_status: q.status,
          }
        })

      const offlineStudents: Student[] = queueItems
        .filter((q) => q.type === 'team')
        .flatMap((q) => {
          const p = q.payload as OfflineTeamPayload
          const matchedTeam = offlineTeams.find((t) => t.id === p.id) ?? null
          return p.students.map((st) => ({
            id: st.id,
            registration_number: 'PENDING-SYNC',
            team_id: p.id,
            student_name: st.student_name,
            age: st.age,
            standard: st.standard,
            created_at: q.created_at,
            team: matchedTeam,
            pass: null,
            sync_status: q.status,
          }))
        })

      // Deduplicate by id (preferring server records)
      const schoolIds = new Set(fetchedSchools.map((s) => s.id))
      const teamIds = new Set(fetchedTeams.map((t) => t.id))
      const studentIds = new Set(fetchedStudents.map((st) => st.id))

      setSchools([
        ...offlineSchools.filter((s) => !schoolIds.has(s.id)),
        ...fetchedSchools.map((s) => ({ ...s, sync_status: 'synced' as const })),
      ])
      setTeams([
        ...offlineTeams.filter((t) => !teamIds.has(t.id)),
        ...fetchedTeams.map((t) => ({ ...t, sync_status: 'synced' as const })),
      ])
      setStudents([
        ...offlineStudents.filter((st) => !studentIds.has(st.id)),
        ...fetchedStudents.map((st) => ({ ...st, sync_status: 'synced' as const })),
      ])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load registration data')
    } finally {
      setLoading(false)
    }
  }, [user, profile, isAdmin, isOnline, queueItems])

  useEffect(() => {
    reload()
  }, [reload])

  return { schools, teams, students, coordinators, auditLogs, loading, error, reload }
}
