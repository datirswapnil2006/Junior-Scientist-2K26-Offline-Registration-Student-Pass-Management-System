import { useMemo, useState } from 'react'
import {
  Building2,
  CheckCircle2,
  Download,
  Edit2,
  Eye,
  FileSpreadsheet,
  PlusCircle,
  Search,
  Share2,
  Trash2,
  Users,
} from 'lucide-react'
import { useApp } from '@/contexts/AppContext'
import { supabase } from '@/lib/supabase'
import { downloadPassesPdf, generatePassesPdfBlob } from '@/lib/pdfGenerator'
import { exportRegistrationWorkbook } from '@/lib/excelExport'
import { buildWhatsAppShareUrl, formatDate, sanitizeText } from '@/lib/utils'
import { useToast } from '@/components/ui/toast'
import type { DistributionStatus, School, Student, Team } from '@/types/database'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Modal,
  Select,
} from '@/components/ui/primitives'

interface SchoolManagementViewProps {
  schools: School[]
  teams: Team[]
  students: Student[]
  onReload: () => Promise<void>
  onAddTeam: (schoolId: string) => void
  onViewStudents: (schoolId: string) => void
}

const PAGE_SIZE = 10

export function SchoolManagementView({
  schools,
  teams,
  students,
  onReload,
  onAddTeam,
  onViewStudents,
}: SchoolManagementViewProps) {
  const { isAdmin, settings, user } = useApp()
  const { toast } = useToast()

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | DistributionStatus>('all')
  const [sortBy, setSortBy] = useState<'newest' | 'name'>('newest')
  const [page, setPage] = useState(1)

  const [viewingSchool, setViewingSchool] = useState<School | null>(null)
  const [editingSchool, setEditingSchool] = useState<School | null>(null)
  const [editForm, setEditForm] = useState({
    school_name: '',
    address: '',
    city: '',
    teacher_name: '',
    teacher_contact: '',
    teacher_email: '',
  })
  const [saving, setSaving] = useState(false)

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = schools.filter((s) => {
      if (statusFilter !== 'all' && s.distribution_status !== statusFilter) return false
      if (
        q &&
        !s.school_name.toLowerCase().includes(q) &&
        !s.school_code.toLowerCase().includes(q) &&
        !s.teacher_name.toLowerCase().includes(q) &&
        !s.city.toLowerCase().includes(q)
      ) {
        return false
      }
      return true
    })
    if (sortBy === 'name') {
      return [...list].sort((a, b) => a.school_name.localeCompare(b.school_name))
    }
    return list
  }, [schools, search, statusFilter, sortBy])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  const getSchoolStats = (schoolId: string) => {
    const sTeams = teams.filter((t) => t.school_id === schoolId)
    const teamIds = new Set(sTeams.map((t) => t.id))
    const sStudents = students.filter((st) => teamIds.has(st.team_id))
    const issued = sStudents.filter((st) => Boolean(st.pass?.pass_token))
    return { teamsCount: sTeams.length, studentsCount: sStudents.length, issuedStudents: issued }
  }

  const updateDistributionStatus = async (school: School, status: DistributionStatus) => {
    const { error } = await supabase
      .from('schools')
      .update({ distribution_status: status })
      .eq('id', school.id)
    if (!error) {
      if (viewingSchool?.id === school.id) {
        setViewingSchool({ ...school, distribution_status: status })
      }
      await onReload()
    }
  }

  const handleDownloadSchoolPasses = async (school: School) => {
    const { issuedStudents } = getSchoolStats(school.id)
    if (issuedStudents.length === 0) {
      toast({
        type: 'error',
        title: 'No Passes Ready',
        description: 'Register at least one synced team for this school first.',
      })
      return
    }
    await downloadPassesPdf(
      issuedStudents,
      settings,
      `${school.school_code}_${school.school_name.replace(/\s+/g, '_')}_Passes.pdf`
    )
    if (school.distribution_status === 'pending') {
      await updateDistributionStatus(school, 'downloaded')
    }
    toast({
      type: 'success',
      title: 'School Passes Downloaded',
      description: `Generated PDF with ${issuedStudents.length} student passes.`,
    })
  }

  const handleSharePasses = async (school: School) => {
    const { issuedStudents, teamsCount } = getSchoolStats(school.id)
    if (issuedStudents.length === 0) {
      toast({ type: 'error', title: 'No Passes to Share' })
      return
    }

    const message = `Greetings ${school.teacher_name},\n\nYour school "${school.school_name}" (${school.school_code}) is registered for ${settings.event_title} (${settings.organizer_name}).\nTotal Teams: ${teamsCount}\nTotal Student Passes: ${issuedStudents.length}\nEvent Date: ${formatDate(settings.event_date)}\n\nPlease find the attached student entry passes PDF.`

    // Try native Web Share API with file if supported (mobile browsers)
    if (navigator.share) {
      try {
        const blob = await generatePassesPdfBlob(issuedStudents, settings)
        const file = new File([blob], `${school.school_code}_Passes.pdf`, {
          type: 'application/pdf',
        })
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: `${settings.event_title} – ${school.school_name} Passes`,
            text: message,
            files: [file],
          })
          await updateDistributionStatus(school, 'shared')
          toast({ type: 'success', title: 'Pass PDF Shared' })
          return
        }
      } catch {
        // Fallback to WhatsApp link below
      }
    }

    // Fallback: Open WhatsApp pre-filled message & download PDF for manual attachment
    await handleDownloadSchoolPasses(school)
    const waUrl = buildWhatsAppShareUrl(school.teacher_contact, message)
    window.open(waUrl, '_blank', 'noopener,noreferrer')
    await updateDistributionStatus(school, 'shared')
    toast({
      type: 'info',
      title: 'WhatsApp Opened & PDF Downloaded',
      description: 'Attach the downloaded PDF in WhatsApp and confirm delivery once sent.',
    })
  }

  const handleOpenEdit = (school: School) => {
    setEditingSchool(school)
    setEditForm({
      school_name: school.school_name,
      address: school.address,
      city: school.city,
      teacher_name: school.teacher_name,
      teacher_contact: school.teacher_contact,
      teacher_email: school.teacher_email ?? '',
    })
  }

  const handleSaveEdit = async () => {
    if (!editingSchool) return
    setSaving(true)
    const { error } = await supabase
      .from('schools')
      .update({
        school_name: sanitizeText(editForm.school_name),
        address: sanitizeText(editForm.address),
        city: sanitizeText(editForm.city),
        teacher_name: sanitizeText(editForm.teacher_name),
        teacher_contact: sanitizeText(editForm.teacher_contact),
        teacher_email: editForm.teacher_email ? sanitizeText(editForm.teacher_email) : null,
      })
      .eq('id', editingSchool.id)
    setSaving(false)
    if (error) {
      toast({ type: 'error', title: 'Update Failed', description: error.message })
    } else {
      await supabase.from('audit_logs').insert({
        user_id: user?.id ?? null,
        action: 'UPDATE_SCHOOL',
        entity_type: 'school',
        entity_id: editingSchool.id,
        details: { school_name: editForm.school_name },
      })
      toast({ type: 'success', title: 'School Updated' })
      setEditingSchool(null)
      await onReload()
    }
  }

  const handleDeleteSchool = async (school: School) => {
    if (!isAdmin) return
    if (!window.confirm(`Delete "${school.school_name}" and all its teams & students? This cannot be undone.`)) {
      return
    }
    const { error } = await supabase.from('schools').delete().eq('id', school.id)
    if (error) {
      toast({ type: 'error', title: 'Delete Failed', description: error.message })
    } else {
      await supabase.from('audit_logs').insert({
        user_id: user?.id ?? null,
        action: 'DELETE_SCHOOL',
        entity_type: 'school',
        entity_id: school.id,
        details: { school_code: school.school_code, school_name: school.school_name },
      })
      toast({ type: 'success', title: 'School Deleted' })
      await onReload()
    }
  }

  const handleExportSingleSchool = async (school: School) => {
    const sTeams = teams.filter((t) => t.school_id === school.id)
    const teamIds = new Set(sTeams.map((t) => t.id))
    const sStudents = students.filter((st) => teamIds.has(st.team_id))
    await exportRegistrationWorkbook({
      schools: [school],
      teams: sTeams,
      students: sStudents,
      filename: `${school.school_code}_Report.xlsx`,
    })
    toast({ type: 'success', title: 'School Excel Report Exported' })
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Building2 className="h-5 w-5 text-navy-700" />
              Registered Schools ({filtered.length})
            </CardTitle>
            <CardDescription>
              Manage schools, add teams, distribute teacher passes, and export reports.
            </CardDescription>
          </div>

          <div className="flex flex-wrap gap-2">
            <div className="relative w-full sm:w-60">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Search school, ID, teacher..."
                className="pl-9"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
              />
            </div>
            <Select
              className="w-40"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as 'all' | DistributionStatus)
                setPage(1)
              }}
            >
              <option value="all">All Pass Status</option>
              <option value="pending">Pending</option>
              <option value="downloaded">Downloaded</option>
              <option value="shared">Shared</option>
              <option value="confirmed">Confirmed</option>
            </Select>
            <Select
              className="w-36"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'newest' | 'name')}
            >
              <option value="newest">Newest First</option>
              <option value="name">Name (A–Z)</option>
            </Select>
          </div>
        </CardHeader>

        <CardContent>
          {/* Mobile Card List */}
          <div className="space-y-3 md:hidden">
            {paginated.map((school) => {
              const stats = getSchoolStats(school.id)
              return (
                <div
                  key={school.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono text-[11px] font-bold text-navy-700">
                        {school.school_code}
                      </p>
                      <h4 className="font-bold text-slate-900 leading-snug">
                        {school.school_name}
                      </h4>
                      <p className="text-xs text-slate-500">
                        {school.city}, {school.district}
                      </p>
                    </div>
                    <Badge variant="default" className="shrink-0">
                      {stats.teamsCount}T · {stats.studentsCount}S
                    </Badge>
                  </div>

                  <div className="text-xs text-slate-600 space-y-0.5 border-t border-slate-200/70 pt-2">
                    <p>
                      <span className="text-slate-400">Teacher:</span> {school.teacher_name} ({school.teacher_contact})
                    </p>
                    <p>
                      <span className="text-slate-400">By:</span>{' '}
                      {school.coordinator?.full_name ?? school.submitted_by_name ?? 'Field Submission'}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <Button size="sm" variant="outline" onClick={() => setViewingSchool(school)}>
                      <Eye className="h-3.5 w-3.5" /> Passes
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => onAddTeam(school.id)}>
                      <PlusCircle className="h-3.5 w-3.5" /> Team
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => handleDownloadSchoolPasses(school)}>
                      <Download className="h-3.5 w-3.5 text-emerald-600" /> PDF
                    </Button>
                    {school.sync_status === 'synced' && (
                      <Button size="sm" variant="ghost" onClick={() => handleOpenEdit(school)}>
                        <Edit2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                    {isAdmin && (
                      <Button size="sm" variant="ghost" onClick={() => handleDeleteSchool(school)}>
                        <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                      </Button>
                    )}
                  </div>
                </div>
              )
            })}
            {paginated.length === 0 && (
              <p className="py-8 text-center text-sm text-slate-400">
                No schools found matching your search.
              </p>
            )}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
                  <th className="py-3 pr-3">School ID</th>
                  <th className="py-3 pr-3">School Name</th>
                  <th className="py-3 pr-3">Teacher</th>
                  <th className="py-3 pr-3">Contact</th>
                  <th className="py-3 pr-3 text-center">Teams</th>
                  <th className="py-3 pr-3 text-center">Students</th>
                  <th className="py-3 pr-3">Coordinator</th>
                  <th className="py-3 pr-3">Registered</th>
                  <th className="py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginated.map((school) => {
                  const stats = getSchoolStats(school.id)
                  return (
                    <tr key={school.id} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-3 font-mono text-xs font-semibold text-navy-900">
                        {school.school_code}
                      </td>
                      <td className="py-3 pr-3">
                        <p className="font-semibold text-slate-900">{school.school_name}</p>
                        <p className="text-xs text-slate-500">
                          {school.city}, {school.district}
                        </p>
                      </td>
                      <td className="py-3 pr-3 text-xs text-slate-700">{school.teacher_name}</td>
                      <td className="py-3 pr-3 font-mono text-xs text-slate-600">
                        {school.teacher_contact}
                      </td>
                      <td className="py-3 pr-3 text-center font-semibold">{stats.teamsCount}</td>
                      <td className="py-3 pr-3 text-center font-semibold">{stats.studentsCount}</td>
                      <td className="py-3 pr-3 text-xs text-slate-600">
                        {school.coordinator?.full_name ?? school.submitted_by_name ?? 'Field Submission'}
                      </td>
                      <td className="py-3 pr-3 text-xs text-slate-500">
                        {formatDate(school.created_at)}
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            size="icon"
                            variant="ghost"
                            title="View & Distribute Passes"
                            onClick={() => setViewingSchool(school)}
                          >
                            <Eye className="h-4 w-4 text-navy-700" />
                          </Button>
                          {school.sync_status === 'synced' && (
                            <Button
                              size="icon"
                              variant="ghost"
                              title="Edit School"
                              onClick={() => handleOpenEdit(school)}
                            >
                              <Edit2 className="h-4 w-4 text-slate-600" />
                            </Button>
                          )}
                          <Button
                            size="icon"
                            variant="ghost"
                            title="Add Team"
                            onClick={() => onAddTeam(school.id)}
                          >
                            <PlusCircle className="h-4 w-4 text-blue-600" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            title="View Students"
                            onClick={() => onViewStudents(school.id)}
                          >
                            <Users className="h-4 w-4 text-indigo-600" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            title="Download School Passes"
                            onClick={() => handleDownloadSchoolPasses(school)}
                          >
                            <Download className="h-4 w-4 text-emerald-600" />
                          </Button>
                          {isAdmin && (
                            <>
                              <Button
                                size="icon"
                                variant="ghost"
                                title="Export School Report"
                                onClick={() => handleExportSingleSchool(school)}
                              >
                                <FileSpreadsheet className="h-4 w-4 text-teal-700" />
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                title="Delete School"
                                onClick={() => handleDeleteSchool(school)}
                              >
                                <Trash2 className="h-4 w-4 text-rose-600" />
                              </Button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
                {paginated.length === 0 && (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-sm text-slate-400">
                      No schools found matching your search.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-slate-600">
              <span>
                Page {page} of {totalPages}
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* View School & Teacher Pass Distribution Modal */}
      <Modal
        open={Boolean(viewingSchool)}
        onClose={() => setViewingSchool(null)}
        title={viewingSchool?.school_name ?? 'School Details'}
        description={`School ID: ${viewingSchool?.school_code ?? ''}`}
      >
        {viewingSchool && (() => {
          const stats = getSchoolStats(viewingSchool.id)
          return (
            <div className="space-y-5">
              <div className="grid gap-3 rounded-xl bg-slate-50 p-4 text-sm sm:grid-cols-2">
                <div>
                  <p className="text-xs text-slate-500">Address</p>
                  <p className="font-medium text-slate-900">
                    {viewingSchool.address}, {viewingSchool.city}, {viewingSchool.district},{' '}
                    {viewingSchool.state} - {viewingSchool.pin_code}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Teacher Representative</p>
                  <p className="font-medium text-slate-900">{viewingSchool.teacher_name}</p>
                  <p className="text-xs text-slate-600">
                    {viewingSchool.teacher_contact}
                    {viewingSchool.teacher_email ? ` · ${viewingSchool.teacher_email}` : ''}
                  </p>
                </div>
              </div>

              {/* Teacher Pass Distribution Interface */}
              <div className="rounded-xl border border-navy-100 bg-navy-50/40 p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-bold text-navy-900">Teacher Pass Distribution</h4>
                    <p className="text-xs text-slate-600">
                      Download or share entry passes with the school teacher representative.
                    </p>
                  </div>
                  <Badge
                    variant={
                      viewingSchool.distribution_status === 'confirmed'
                        ? 'success'
                        : viewingSchool.distribution_status === 'shared'
                          ? 'info'
                          : viewingSchool.distribution_status === 'downloaded'
                            ? 'default'
                            : 'warning'
                    }
                  >
                    Status: {viewingSchool.distribution_status.toUpperCase()}
                  </Badge>
                </div>

                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="rounded-lg bg-white p-3 border border-slate-200">
                    <p className="text-xl font-bold text-navy-900">{stats.teamsCount}</p>
                    <p className="text-[11px] text-slate-500">Total Teams</p>
                  </div>
                  <div className="rounded-lg bg-white p-3 border border-slate-200">
                    <p className="text-xl font-bold text-navy-900">{stats.studentsCount}</p>
                    <p className="text-[11px] text-slate-500">Total Students</p>
                  </div>
                  <div className="rounded-lg bg-white p-3 border border-slate-200">
                    <p className="text-xl font-bold text-emerald-700">{stats.issuedStudents.length}</p>
                    <p className="text-[11px] text-slate-500">Generated Passes</p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => handleDownloadSchoolPasses(viewingSchool)}>
                    <Download className="h-4 w-4" />
                    Download All School Passes (PDF)
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleSharePasses(viewingSchool)}
                  >
                    <Share2 className="h-4 w-4 text-emerald-600" />
                    Share via WhatsApp / Native Share
                  </Button>
                  {viewingSchool.distribution_status !== 'confirmed' && (
                    <Button
                      size="sm"
                      variant="success"
                      onClick={() => updateDistributionStatus(viewingSchool, 'confirmed')}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Confirm Teacher Delivery
                    </Button>
                  )}
                </div>
              </div>
            </div>
          )
        })()}
      </Modal>

      {/* Edit School Modal */}
      <Modal
        open={Boolean(editingSchool)}
        onClose={() => setEditingSchool(null)}
        title="Edit School Record"
        description={`School ID: ${editingSchool?.school_code ?? ''}`}
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>School Name</Label>
            <Input
              value={editForm.school_name}
              onChange={(e) => setEditForm((f) => ({ ...f, school_name: e.target.value }))}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Address</Label>
              <Input
                value={editForm.address}
                onChange={(e) => setEditForm((f) => ({ ...f, address: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label>City</Label>
              <Input
                value={editForm.city}
                onChange={(e) => setEditForm((f) => ({ ...f, city: e.target.value }))}
              />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Teacher Name</Label>
              <Input
                value={editForm.teacher_name}
                onChange={(e) => setEditForm((f) => ({ ...f, teacher_name: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Contact Number</Label>
              <Input
                value={editForm.teacher_contact}
                onChange={(e) => setEditForm((f) => ({ ...f, teacher_contact: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Teacher Email</Label>
              <Input
                value={editForm.teacher_email}
                onChange={(e) => setEditForm((f) => ({ ...f, teacher_email: e.target.value }))}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setEditingSchool(null)}>
              Cancel
            </Button>
            <Button onClick={handleSaveEdit} disabled={saving}>
              {saving ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
