import { useEffect, useMemo, useState } from 'react'
import { Download, Eye, GraduationCap, Search } from 'lucide-react'
import { useApp } from '@/contexts/AppContext'
import { downloadPassesPdf } from '@/lib/pdfGenerator'
import { useToast } from '@/components/ui/toast'
import type { Profile, School, Student, Team } from '@/types/database'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Modal,
  Select,
} from '@/components/ui/primitives'

interface StudentManagementViewProps {
  schools: School[]
  teams: Team[]
  students: Student[]
  coordinators: Profile[]
  initialSchoolFilter?: string | null
}

export function StudentManagementView({
  schools,
  teams,
  students,
  coordinators,
  initialSchoolFilter,
}: StudentManagementViewProps) {
  const { settings, isAdmin } = useApp()
  const { toast } = useToast()

  const [search, setSearch] = useState('')
  const [schoolFilter, setSchoolFilter] = useState(initialSchoolFilter || '')
  const [teamFilter, setTeamFilter] = useState('')
  const [coordinatorFilter, setCoordinatorFilter] = useState('')
  const [viewingStudent, setViewingStudent] = useState<Student | null>(null)

  useEffect(() => {
    if (initialSchoolFilter) {
      setSchoolFilter(initialSchoolFilter)
    }
  }, [initialSchoolFilter])

  const filteredTeams = useMemo(
    () => (schoolFilter ? teams.filter((t) => t.school_id === schoolFilter) : teams),
    [teams, schoolFilter]
  )

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase()
    return students.filter((st) => {
      if (schoolFilter && st.team?.school_id !== schoolFilter) return false
      if (teamFilter && st.team_id !== teamFilter) return false
      if (coordinatorFilter && st.team?.coordinator_id !== coordinatorFilter) return false
      if (
        q &&
        !st.student_name.toLowerCase().includes(q) &&
        !st.registration_number.toLowerCase().includes(q)
      ) {
        return false
      }
      return true
    })
  }, [students, schoolFilter, teamFilter, coordinatorFilter, search])

  const handleDownloadPass = async (student: Student) => {
    if (!student.pass?.pass_token) {
      toast({
        type: 'error',
        title: 'Pass Not Synced Yet',
        description: 'Sync offline records first to issue a QR pass.',
      })
      return
    }
    await downloadPassesPdf(
      [student],
      settings,
      `${student.registration_number}_${student.student_name.replace(/\s+/g, '_')}.pdf`
    )
    toast({ type: 'success', title: 'Student Pass Downloaded' })
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-lg">
                <GraduationCap className="h-5 w-5 text-navy-700" />
                Student Database ({filteredStudents.length})
              </CardTitle>
              <CardDescription>
                Search and filter registered participants across schools, teams, and coordinators.
              </CardDescription>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Search name or JS26 ID..."
                className="pl-9"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <Select
              value={schoolFilter}
              onChange={(e) => {
                setSchoolFilter(e.target.value)
                setTeamFilter('')
              }}
            >
              <option value="">All Schools</option>
              {schools.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.school_name}
                </option>
              ))}
            </Select>

            <Select value={teamFilter} onChange={(e) => setTeamFilter(e.target.value)}>
              <option value="">All Teams</option>
              {filteredTeams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.group_name} ({t.team_code})
                </option>
              ))}
            </Select>

            {isAdmin && (
              <Select
                value={coordinatorFilter}
                onChange={(e) => setCoordinatorFilter(e.target.value)}
              >
                <option value="">All Coordinators</option>
                {coordinators.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.full_name}
                  </option>
                ))}
              </Select>
            )}
          </div>
        </CardHeader>

        <CardContent>
          {/* Mobile Card List */}
          <div className="space-y-3 md:hidden">
            {filteredStudents.map((st) => (
              <div
                key={st.id}
                className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono text-[11px] font-bold text-navy-800">
                      {st.registration_number}
                    </p>
                    <p className="font-bold text-slate-900">{st.student_name}</p>
                    <p className="text-xs text-slate-500 truncate">
                      {st.team?.school?.school_name ?? '—'}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <Badge variant={st.team?.payment_status === 'paid' ? 'success' : 'warning'}>
                      {(st.team?.payment_status ?? 'unpaid').toUpperCase()}
                    </Badge>
                    <Badge
                      variant={
                        st.pass?.status === 'verified'
                          ? 'success'
                          : st.pass?.status === 'issued'
                            ? 'info'
                            : 'warning'
                      }
                    >
                      {st.pass?.status?.toUpperCase() ?? 'PENDING'}
                    </Badge>
                  </div>
                </div>

                <div className="text-xs text-slate-600 border-t border-slate-200/70 pt-2 flex items-center justify-between gap-2">
                  <span className="truncate">
                    {st.team?.group_name ?? '—'} · Std {st.standard} · {st.age}y
                  </span>
                  <div className="flex gap-1 shrink-0">
                    <Button size="sm" variant="outline" onClick={() => setViewingStudent(st)}>
                      <Eye className="h-3.5 w-3.5" />
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => handleDownloadPass(st)}>
                      <Download className="h-3.5 w-3.5 text-emerald-600" /> PDF
                    </Button>
                  </div>
                </div>
              </div>
            ))}
            {filteredStudents.length === 0 && (
              <p className="py-8 text-center text-sm text-slate-400">
                No students match the selected filters.
              </p>
            )}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
                  <th className="py-3 pr-3">Reg. ID</th>
                  <th className="py-3 pr-3">Student Name</th>
                  <th className="py-3 pr-3">School</th>
                  <th className="py-3 pr-3">Team</th>
                  <th className="py-3 pr-3">Age</th>
                  <th className="py-3 pr-3">Std</th>
                  <th className="py-3 pr-3">Project Title</th>
                  <th className="py-3 pr-3">Payment</th>
                  <th className="py-3 pr-3">Pass Status</th>
                  <th className="py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredStudents.map((st) => (
                  <tr key={st.id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-3 font-mono text-xs font-semibold text-navy-900">
                      {st.registration_number}
                    </td>
                    <td className="py-3 pr-3 font-medium text-slate-900">{st.student_name}</td>
                    <td className="py-3 pr-3 text-xs text-slate-600">
                      {st.team?.school?.school_name ?? '—'}
                    </td>
                    <td className="py-3 pr-3 text-xs text-slate-600">
                      {st.team?.group_name ?? '—'}
                    </td>
                    <td className="py-3 pr-3 text-xs">{st.age}</td>
                    <td className="py-3 pr-3 text-xs">{st.standard}</td>
                    <td className="py-3 pr-3 text-xs text-slate-600 max-w-[200px] truncate">
                      {st.team?.project_title ?? '—'}
                    </td>
                    <td className="py-3 pr-3">
                      <Badge variant={st.team?.payment_status === 'paid' ? 'success' : 'warning'}>
                        {(st.team?.payment_status ?? 'unpaid').toUpperCase()}
                      </Badge>
                    </td>
                    <td className="py-3 pr-3">
                      <Badge
                        variant={
                          st.pass?.status === 'verified'
                            ? 'success'
                            : st.pass?.status === 'issued'
                              ? 'info'
                              : 'warning'
                        }
                      >
                        {st.pass?.status?.toUpperCase() ?? 'PENDING'}
                      </Badge>
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex gap-1">
                        <Button
                          size="icon"
                          variant="ghost"
                          title="View Details"
                          onClick={() => setViewingStudent(st)}
                        >
                          <Eye className="h-4 w-4 text-navy-700" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          title="Download Individual Pass"
                          onClick={() => handleDownloadPass(st)}
                        >
                          <Download className="h-4 w-4 text-emerald-600" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredStudents.length === 0 && (
                  <tr>
                    <td colSpan={10} className="py-10 text-center text-sm text-slate-400">
                      No students match the selected filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Modal
        open={Boolean(viewingStudent)}
        onClose={() => setViewingStudent(null)}
        title={viewingStudent?.student_name ?? 'Student Details'}
        description={`Registration ID: ${viewingStudent?.registration_number ?? ''}`}
        maxWidth="max-w-lg"
      >
        {viewingStudent && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4">
              <div>
                <p className="text-xs text-slate-500">Age / Standard</p>
                <p className="font-semibold">
                  {viewingStudent.age} yrs · {viewingStudent.standard}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Pass Status</p>
                <Badge variant={viewingStudent.pass?.status === 'verified' ? 'success' : 'info'}>
                  {viewingStudent.pass?.status?.toUpperCase() ?? 'PENDING SYNC'}
                </Badge>
              </div>
              <div className="col-span-2">
                <p className="text-xs text-slate-500">School</p>
                <p className="font-semibold">{viewingStudent.team?.school?.school_name ?? '—'}</p>
              </div>
              <div className="col-span-2">
                <p className="text-xs text-slate-500">Team & Project</p>
                <p className="font-semibold">
                  {viewingStudent.team?.group_name} ({viewingStudent.team?.team_code})
                </p>
                <p className="text-xs text-slate-600">{viewingStudent.team?.project_title}</p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setViewingStudent(null)}>
                Close
              </Button>
              <Button onClick={() => handleDownloadPass(viewingStudent)}>
                <Download className="h-4 w-4" />
                Download Pass PDF
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
