import {
  Building2,
  Users,
  GraduationCap,
  UserCheck,
  Ticket,
  RefreshCw,
  PlusCircle,
  FileSpreadsheet,
  ArrowRight,
  Activity,
  Award,
} from 'lucide-react'
import { useApp } from '@/contexts/AppContext'
import { useSync } from '@/contexts/SyncContext'
import { formatDateTime } from '@/lib/utils'
import type { AuditLog, NavTab, Profile, School, Student, Team } from '@/types/database'
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/primitives'

interface DashboardViewProps {
  schools: School[]
  teams: Team[]
  students: Student[]
  coordinators: Profile[]
  auditLogs: AuditLog[]
  loading: boolean
  onNavigate: (tab: NavTab) => void
}

export function DashboardView({
  schools,
  teams,
  students,
  coordinators,
  auditLogs,
  loading,
  onNavigate,
}: DashboardViewProps) {
  const { isAdmin, profile } = useApp()
  const { pendingCount, syncState, syncNow, isOnline } = useSync()

  const generatedPasses = students.filter((s) => Boolean(s.pass)).length
  const coordinatorCount = isAdmin
    ? coordinators.filter((c) => c.role === 'coordinator').length
    : 1

  const stats = [
    {
      label: 'Registered Schools',
      value: schools.length,
      icon: Building2,
      color: 'text-navy-900 bg-navy-50',
    },
    {
      label: 'Total Teams',
      value: teams.length,
      icon: Users,
      color: 'text-blue-700 bg-blue-50',
    },
    {
      label: 'Total Students',
      value: students.length,
      icon: GraduationCap,
      color: 'text-indigo-700 bg-indigo-50',
    },
    {
      label: isAdmin ? 'Coordinators' : 'Your Profile',
      value: isAdmin ? coordinatorCount : profile?.full_name?.split(' ')[0] ?? 'Active',
      icon: UserCheck,
      color: 'text-teal-700 bg-teal-50',
    },
    {
      label: 'Generated Passes',
      value: generatedPasses,
      icon: Ticket,
      color: 'text-emerald-700 bg-emerald-50',
    },
    {
      label: 'Pending Syncs',
      value: pendingCount,
      icon: RefreshCw,
      color: pendingCount > 0 ? 'text-amber-700 bg-amber-50' : 'text-slate-600 bg-slate-100',
    },
  ]

  // Coordinator performance aggregation (from actual loaded schools/teams/students)
  const coordinatorPerformance = isAdmin
    ? coordinators
        .filter((c) => c.role === 'coordinator' || schools.some((s) => s.coordinator_id === c.id))
        .map((c) => {
          const cSchools = schools.filter((s) => s.coordinator_id === c.id)
          const cTeams = teams.filter((t) => t.coordinator_id === c.id)
          const cTeamIds = new Set(cTeams.map((t) => t.id))
          const cStudents = students.filter((st) => cTeamIds.has(st.team_id))
          return {
            id: c.id,
            name: c.full_name,
            email: c.email,
            schools: cSchools.length,
            teams: cTeams.length,
            students: cStudents.length,
          }
        })
        .sort((a, b) => b.schools - a.schools)
    : []

  return (
    <div className="space-y-6">
      {/* Welcome & Sync Banner */}
      <div className="flex flex-col gap-4 rounded-2xl bg-gradient-to-r from-navy-900 via-navy-800 to-navy-700 p-6 text-white shadow-md sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-blue-200">
            {isAdmin ? 'Administrator Command Center' : 'Field Coordinator Workspace'}
          </p>
          <h2 className="mt-1 text-xl font-bold sm:text-2xl">
            Welcome back, {profile?.full_name ?? 'Coordinator'}
          </h2>
          <p className="mt-1 text-sm text-blue-100/90">
            {isOnline
              ? 'Connected to Supabase cloud. All registrations are backed up in real time.'
              : 'Offline mode active. Registrations are safely stored in IndexedDB and will auto-sync.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          {pendingCount > 0 && (
            <Button
              variant="secondary"
              size="sm"
              onClick={syncNow}
              disabled={!isOnline || syncState === 'syncing'}
              className="bg-amber-400 text-slate-950 hover:bg-amber-300"
            >
              <RefreshCw className={`h-4 w-4 ${syncState === 'syncing' ? 'animate-spin' : ''}`} />
              Sync {pendingCount} Pending
            </Button>
          )}
          <Button
            size="sm"
            onClick={() => onNavigate('school-registration')}
            className="bg-white text-navy-900 hover:bg-blue-50"
          >
            <PlusCircle className="h-4 w-4" />
            Register New School
          </Button>
        </div>
      </div>

      {/* Statistics Cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {stats.map((stat) => {
          const Icon = stat.icon
          return (
            <Card key={stat.label} className="overflow-hidden">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${stat.color}`}>
                    <Icon className="h-4 w-4" />
                  </div>
                </div>
                <p className="mt-3 text-2xl font-bold tracking-tight text-slate-900">
                  {loading ? '—' : stat.value}
                </p>
                <p className="mt-0.5 text-xs font-medium text-slate-500">{stat.label}</p>
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* Quick Actions */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle>Quick Actions</CardTitle>
          <CardDescription>Jump directly to core registration and pass workflows</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-2.5 pt-2 sm:flex sm:flex-wrap">
          <Button onClick={() => onNavigate('school-registration')}>
            <Building2 className="h-4 w-4" />
            Register New School
          </Button>
          <Button variant="outline" onClick={() => onNavigate('team-registration')}>
            <Users className="h-4 w-4" />
            Add New Team
          </Button>
          <Button variant="outline" onClick={() => onNavigate('student-passes')}>
            <Ticket className="h-4 w-4" />
            Generate Student Passes
          </Button>
          <Button variant="outline" onClick={() => onNavigate('school-management')}>
            <ArrowRight className="h-4 w-4" />
            View All Schools
          </Button>
          {isAdmin && (
            <Button variant="outline" onClick={() => onNavigate('excel-export')}>
              <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
              Export Excel Report
            </Button>
          )}
        </CardContent>
      </Card>

      {/* Recent Registrations Grid */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Recent Schools */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <div>
              <CardTitle>Recent Schools</CardTitle>
              <CardDescription>Latest school visits recorded</CardDescription>
            </div>
            <Button variant="ghost" size="sm" onClick={() => onNavigate('school-management')}>
              View all
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {schools.slice(0, 5).map((school) => (
              <div
                key={school.id}
                className="flex items-start justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/60 p-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900">{school.school_name}</p>
                  <p className="truncate text-xs text-slate-500">
                    {school.city}, {school.district} · {school.teacher_name}
                  </p>
                </div>
                <Badge variant={school.sync_status === 'synced' ? 'default' : 'warning'}>
                  {school.sync_status === 'synced' ? school.school_code : 'Pending'}
                </Badge>
              </div>
            ))}
            {schools.length === 0 && (
              <p className="py-6 text-center text-sm text-slate-400">No schools registered yet.</p>
            )}
          </CardContent>
        </Card>

        {/* Recent Teams */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <div>
              <CardTitle>Recent Teams</CardTitle>
              <CardDescription>3-member project teams</CardDescription>
            </div>
            <Button variant="ghost" size="sm" onClick={() => onNavigate('team-registration')}>
              Add team
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {teams.slice(0, 5).map((team) => (
              <div
                key={team.id}
                className="flex items-start justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/60 p-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900">{team.group_name}</p>
                  <p className="truncate text-xs text-slate-500">{team.project_title}</p>
                  <p className="truncate text-[11px] text-slate-400">
                    {team.school?.school_name ?? 'School'}
                  </p>
                </div>
                <Badge variant={team.sync_status === 'synced' ? 'info' : 'warning'}>
                  {team.sync_status === 'synced' ? team.team_code : 'Pending'}
                </Badge>
              </div>
            ))}
            {teams.length === 0 && (
              <p className="py-6 text-center text-sm text-slate-400">No teams registered yet.</p>
            )}
          </CardContent>
        </Card>

        {/* Recent Students */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <div>
              <CardTitle>Recent Students</CardTitle>
              <CardDescription>Latest issued registration IDs</CardDescription>
            </div>
            <Button variant="ghost" size="sm" onClick={() => onNavigate('student-management')}>
              View all
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {students.slice(0, 5).map((student) => (
              <div
                key={student.id}
                className="flex items-start justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/60 p-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900">{student.student_name}</p>
                  <p className="truncate text-xs text-slate-500">
                    Std: {student.standard} · Age: {student.age}
                  </p>
                </div>
                <Badge variant={student.pass ? 'success' : 'warning'} className="font-mono">
                  {student.registration_number}
                </Badge>
              </div>
            ))}
            {students.length === 0 && (
              <p className="py-6 text-center text-sm text-slate-400">No students registered yet.</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Activity & Coordinator Performance */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-navy-600" />
              Registration Activity
            </CardTitle>
            <CardDescription>
              {isAdmin ? 'Recent audit trail across all coordinators' : 'Your latest synced registrations'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isAdmin && auditLogs.length > 0 ? (
              <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                {auditLogs.slice(0, 10).map((log) => (
                  <div
                    key={log.id}
                    className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-semibold text-slate-800">{log.action}</span>{' '}
                      <span className="text-slate-500">({log.entity_type})</span>
                      <p className="text-[11px] text-slate-400">
                        By {log.user?.full_name ?? 'System'}
                      </p>
                    </div>
                    <span className="text-[11px] text-slate-400">
                      {formatDateTime(log.created_at)}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                {schools.slice(0, 6).map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-semibold text-slate-800">{s.school_name}</span>
                      <p className="text-[11px] text-slate-500">Teacher: {s.teacher_name}</p>
                    </div>
                    <span className="text-[11px] text-slate-400">{formatDateTime(s.created_at)}</span>
                  </div>
                ))}
                {schools.length === 0 && (
                  <p className="py-6 text-center text-sm text-slate-400">No activity recorded yet.</p>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Award className="h-4 w-4 text-navy-600" />
              Coordinator Performance
            </CardTitle>
            <CardDescription>
              {isAdmin ? 'Live school & student registration totals by coordinator' : 'Your personal registration summary'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isAdmin ? (
              coordinatorPerformance.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="pb-2 font-semibold">Coordinator</th>
                        <th className="pb-2 font-semibold text-right">Schools</th>
                        <th className="pb-2 font-semibold text-right">Teams</th>
                        <th className="pb-2 font-semibold text-right">Students</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {coordinatorPerformance.map((cp) => (
                        <tr key={cp.id}>
                          <td className="py-2.5">
                            <p className="font-semibold text-slate-800">{cp.name}</p>
                            <p className="text-[11px] text-slate-400">{cp.email}</p>
                          </td>
                          <td className="py-2.5 text-right font-semibold text-navy-900">{cp.schools}</td>
                          <td className="py-2.5 text-right text-slate-700">{cp.teams}</td>
                          <td className="py-2.5 text-right text-slate-700">{cp.students}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="py-6 text-center text-sm text-slate-400">No coordinator data available.</p>
              )
            ) : (
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="rounded-xl bg-slate-50 p-4">
                  <p className="text-2xl font-bold text-navy-900">{schools.length}</p>
                  <p className="text-xs text-slate-500">Schools</p>
                </div>
                <div className="rounded-xl bg-slate-50 p-4">
                  <p className="text-2xl font-bold text-navy-900">{teams.length}</p>
                  <p className="text-xs text-slate-500">Teams</p>
                </div>
                <div className="rounded-xl bg-slate-50 p-4">
                  <p className="text-2xl font-bold text-navy-900">{students.length}</p>
                  <p className="text-xs text-slate-500">Students</p>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
