import { useMemo, useState } from 'react'
import { Download, FileDown, QrCode, Search, Ticket, Users, Building2 } from 'lucide-react'
import { useApp } from '@/contexts/AppContext'
import { downloadPassesPdf } from '@/lib/pdfGenerator'
import { useToast } from '@/components/ui/toast'
import type { School, Student, Team } from '@/types/database'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Select,
} from '@/components/ui/primitives'

interface StudentPassesViewProps {
  schools: School[]
  teams: Team[]
  students: Student[]
}

export function StudentPassesView({ schools, teams, students }: StudentPassesViewProps) {
  const { settings, isAdmin } = useApp()
  const { toast } = useToast()

  const [selectedSchoolId, setSelectedSchoolId] = useState('')
  const [selectedTeamId, setSelectedTeamId] = useState('')
  const [search, setSearch] = useState('')
  const [busy, setBusy] = useState<string | null>(null)

  const issuedStudents = useMemo(
    () => students.filter((st) => Boolean(st.pass?.pass_token)),
    [students]
  )

  const filteredTeams = useMemo(
    () => (selectedSchoolId ? teams.filter((t) => t.school_id === selectedSchoolId) : teams),
    [teams, selectedSchoolId]
  )

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase()
    return issuedStudents.filter((st) => {
      if (selectedSchoolId && st.team?.school_id !== selectedSchoolId) return false
      if (selectedTeamId && st.team_id !== selectedTeamId) return false
      if (
        q &&
        !st.student_name.toLowerCase().includes(q) &&
        !st.registration_number.toLowerCase().includes(q)
      ) {
        return false
      }
      return true
    })
  }, [issuedStudents, selectedSchoolId, selectedTeamId, search])

  const handleDownload = async (list: Student[], filename: string, label: string) => {
    if (list.length === 0) {
      toast({ type: 'error', title: 'No Issued Passes', description: 'Selected scope has no synced passes yet.' })
      return
    }
    setBusy(label)
    try {
      await downloadPassesPdf(list, settings, filename)
      toast({
        type: 'success',
        title: 'PDF Passes Generated',
        description: `Downloaded ${list.length} pass${list.length > 1 ? 'es' : ''} as ${filename}`,
      })
    } catch (err) {
      toast({
        type: 'error',
        title: 'PDF Generation Failed',
        description: err instanceof Error ? err.message : 'Unable to generate PDF',
      })
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-6">
      {/* Bulk Pass Generation Options */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Building2 className="h-4 w-4 text-navy-700" />
              School-Wise Bulk PDF
            </CardTitle>
            <CardDescription>All student passes for one school in a single A4 PDF</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Select
              value={selectedSchoolId}
              onChange={(e) => {
                setSelectedSchoolId(e.target.value)
                setSelectedTeamId('')
              }}
            >
              <option value="">Select School...</option>
              {schools
                .filter((s) => s.sync_status === 'synced')
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.school_name} ({s.school_code})
                  </option>
                ))}
            </Select>
            <Button
              className="w-full"
              disabled={!selectedSchoolId || busy !== null}
              onClick={() => {
                const school = schools.find((s) => s.id === selectedSchoolId)
                const list = issuedStudents.filter((st) => st.team?.school_id === selectedSchoolId)
                handleDownload(
                  list,
                  `${school?.school_code ?? 'School'}_Passes.pdf`,
                  'school-bulk'
                )
              }}
            >
              <FileDown className="h-4 w-4" />
              {busy === 'school-bulk' ? 'Generating...' : 'Download School Passes'}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Users className="h-4 w-4 text-navy-700" />
              Team Passes (3 Students)
            </CardTitle>
            <CardDescription>Download all three member passes of a team on one page</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Select value={selectedTeamId} onChange={(e) => setSelectedTeamId(e.target.value)}>
              <option value="">Select Team...</option>
              {filteredTeams
                .filter((t) => t.sync_status === 'synced')
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.group_name} ({t.team_code})
                  </option>
                ))}
            </Select>
            <Button
              variant="outline"
              className="w-full"
              disabled={!selectedTeamId || busy !== null}
              onClick={() => {
                const team = teams.find((t) => t.id === selectedTeamId)
                const list = issuedStudents.filter((st) => st.team_id === selectedTeamId)
                handleDownload(
                  list,
                  `${team?.team_code ?? 'Team'}_3_Passes.pdf`,
                  'team-bulk'
                )
              }}
            >
              <Download className="h-4 w-4" />
              {busy === 'team-bulk' ? 'Generating...' : 'Download Team Passes'}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Ticket className="h-4 w-4 text-emerald-700" />
              {isAdmin ? 'All Event Passes Bulk PDF' : 'All Your Issued Passes'}
            </CardTitle>
            <CardDescription>
              Export all {issuedStudents.length} issued student passes into one printable PDF
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col justify-end pt-4">
            <Button
              variant="success"
              className="w-full"
              disabled={issuedStudents.length === 0 || busy !== null}
              onClick={() =>
                handleDownload(
                  issuedStudents,
                  'Junior_Scientist_2K26_All_Passes.pdf',
                  'all-bulk'
                )
              }
            >
              <FileDown className="h-4 w-4" />
              {busy === 'all-bulk'
                ? 'Generating Bulk PDF...'
                : `Download All (${issuedStudents.length})`}
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Individual Passes Table */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <QrCode className="h-5 w-5 text-navy-700" />
              Individual Student Passes ({filteredStudents.length})
            </CardTitle>
            <CardDescription>
              Every pass includes a unique opaque QR verification code and JS26 registration ID.
            </CardDescription>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Search student or JS26 ID..."
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </CardHeader>

        <CardContent>
          {/* Mobile Card List */}
          <div className="space-y-2.5 md:hidden">
            {filteredStudents.map((st) => (
              <div
                key={st.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/50 p-3"
              >
                <div className="min-w-0">
                  <p className="font-mono text-[11px] font-bold text-navy-800">
                    {st.registration_number}
                  </p>
                  <p className="truncate text-sm font-bold text-slate-900">{st.student_name}</p>
                  <p className="truncate text-xs text-slate-500">
                    {st.team?.school?.school_name ?? '—'} · {st.team?.group_name ?? '—'}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  className="shrink-0"
                  disabled={busy !== null}
                  onClick={() =>
                    handleDownload(
                      [st],
                      `${st.registration_number}_${st.student_name.replace(/\s+/g, '_')}.pdf`,
                      st.id
                    )
                  }
                >
                  <Download className="h-3.5 w-3.5 text-emerald-600" />
                  PDF
                </Button>
              </div>
            ))}
            {filteredStudents.length === 0 && (
              <p className="py-8 text-center text-sm text-slate-400">
                No issued student passes match your filter.
              </p>
            )}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
                  <th className="py-3 pr-4">Reg. ID</th>
                  <th className="py-3 pr-4">Student Name</th>
                  <th className="py-3 pr-4">School</th>
                  <th className="py-3 pr-4">Team</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 text-right">Pass PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredStudents.map((st) => (
                  <tr key={st.id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-4 font-mono text-xs font-semibold text-navy-900">
                      {st.registration_number}
                    </td>
                    <td className="py-3 pr-4 font-medium text-slate-900">{st.student_name}</td>
                    <td className="py-3 pr-4 text-xs text-slate-600">
                      {st.team?.school?.school_name ?? '—'}
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-600">
                      {st.team?.group_name ?? '—'}
                    </td>
                    <td className="py-3 pr-4">
                      <Badge variant={st.pass?.status === 'verified' ? 'success' : 'info'}>
                        {st.pass?.status?.toUpperCase() ?? 'ISSUED'}
                      </Badge>
                    </td>
                    <td className="py-3 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy !== null}
                        onClick={() =>
                          handleDownload(
                            [st],
                            `${st.registration_number}_${st.student_name.replace(/\s+/g, '_')}.pdf`,
                            st.id
                          )
                        }
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download
                      </Button>
                    </td>
                  </tr>
                ))}
                {filteredStudents.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-sm text-slate-400">
                      No issued student passes match your filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
