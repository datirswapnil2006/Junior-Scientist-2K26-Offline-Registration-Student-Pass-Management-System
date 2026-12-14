import { useState } from 'react'
import { useFieldArray, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  Building2,
  CheckCircle2,
  Download,
  Lock,
  PlusCircle,
  RefreshCw,
  Trash2,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react'
import {
  schoolSchema,
  teamRegistrationSchema,
  type SchoolFormValues,
  type TeamRegistrationFormValues,
} from '@/lib/validation'
import { isSupabaseConfigured, supabase } from '@/lib/supabase'
import { downloadPassesPdf } from '@/lib/pdfGenerator'
import { formatDate, generateUuid, sanitizeText } from '@/lib/utils'
import { useApp } from '@/contexts/AppContext'
import { useSync } from '@/contexts/SyncContext'
import { useToast } from '@/components/ui/toast'
import type { Student } from '@/types/database'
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
  Select,
  Textarea,
} from '@/components/ui/primitives'

interface SessionSchool {
  id: string
  school_code: string
  school_name: string
  teacher_name: string
}

const SESSION_SCHOOLS_KEY = 'js26_public_session_schools'
const STANDARDS = ['5th', '6th', '7th', '8th', '9th', '10th', '11th', '12th']

export function PublicRegistrationPortal({ onOpenLogin }: { onOpenLogin: () => void }) {
  const { settings } = useApp()
  const { isOnline, pendingCount, syncState, syncNow, queueSchoolOffline, queueTeamOffline } =
    useSync()
  const { toast } = useToast()

  const [step, setStep] = useState<'school' | 'team'>('school')
  const [volunteerName, setVolunteerName] = useState('')
  const [volunteerPhone, setVolunteerPhone] = useState('')
  const [sessionSchools, setSessionSchools] = useState<SessionSchool[]>(() => {
    try {
      const raw = localStorage.getItem(SESSION_SCHOOLS_KEY)
      return raw ? (JSON.parse(raw) as SessionSchool[]) : []
    } catch {
      return []
    }
  })
  const [submittingSchool, setSubmittingSchool] = useState(false)
  const [submittingTeam, setSubmittingTeam] = useState(false)
  const [lastIssuedStudents, setLastIssuedStudents] = useState<Student[]>([])

  const saveSessionSchool = (school: SessionSchool) => {
    setSessionSchools((prev) => {
      const next = [school, ...prev.filter((s) => s.id !== school.id)]
      try {
        localStorage.setItem(SESSION_SCHOOLS_KEY, JSON.stringify(next))
      } catch {
        // ignore storage quota errors
      }
      return next
    })
  }

  const schoolForm = useForm<SchoolFormValues>({
    resolver: zodResolver(schoolSchema),
    defaultValues: { state: 'Maharashtra', district: 'Amravati' },
  })

  const teamForm = useForm<TeamRegistrationFormValues>({
    resolver: zodResolver(teamRegistrationSchema) as any,
    defaultValues: {
      school_id: sessionSchools[0]?.id ?? '',
      group_name: '',
      project_title: '',
      payment_status: 'unpaid',
      students: [{ student_name: '', age: 14, standard: '9th' }],
    },
  })

  const { fields, append, remove } = useFieldArray({
    control: teamForm.control,
    name: 'students',
  })

  const onSubmitSchool = async (values: SchoolFormValues) => {
    setSubmittingSchool(true)
    const schoolId = generateUuid()
    const payload = {
      id: schoolId,
      school_name: sanitizeText(values.school_name),
      address: sanitizeText(values.address),
      city: sanitizeText(values.city),
      district: sanitizeText(values.district),
      state: sanitizeText(values.state),
      pin_code: sanitizeText(values.pin_code),
      teacher_name: sanitizeText(values.teacher_name),
      teacher_contact: sanitizeText(values.teacher_contact),
      teacher_email: values.teacher_email ? sanitizeText(values.teacher_email) : null,
      submitted_by_name: volunteerName ? sanitizeText(volunteerName) : null,
      submitted_by_phone: volunteerPhone ? sanitizeText(volunteerPhone) : null,
    }

    try {
      if (isOnline && isSupabaseConfigured) {
        const { data, error } = await supabase.rpc('register_school_public', {
          p_id: payload.id,
          p_school_name: payload.school_name,
          p_address: payload.address,
          p_city: payload.city,
          p_district: payload.district,
          p_state: payload.state,
          p_pin_code: payload.pin_code,
          p_teacher_name: payload.teacher_name,
          p_teacher_contact: payload.teacher_contact,
          p_teacher_email: payload.teacher_email,
          p_submitted_by_name: payload.submitted_by_name,
          p_submitted_by_phone: payload.submitted_by_phone,
        })
        if (error) throw new Error(error.message)

        const created = data as { id: string; school_code: string; school_name: string; teacher_name: string }
        saveSessionSchool(created)
        teamForm.setValue('school_id', created.id)
        toast({
          type: 'success',
          title: 'School Registered!',
          description: `School ID: ${created.school_code}. Now add teams for this school.`,
        })
      } else {
        await queueSchoolOffline(payload)
        saveSessionSchool({
          id: payload.id,
          school_code: 'OFFLINE-PENDING',
          school_name: payload.school_name,
          teacher_name: payload.teacher_name,
        })
        teamForm.setValue('school_id', payload.id)
        toast({
          type: 'info',
          title: 'School Saved Offline',
          description: 'Stored in IndexedDB. You can add teams right away.',
        })
      }

      schoolForm.reset({ state: 'Maharashtra', district: 'Amravati' })
      setStep('team')
    } catch (err) {
      toast({
        type: 'error',
        title: 'School Registration Failed',
        description: err instanceof Error ? err.message : 'Unable to register school',
      })
    } finally {
      setSubmittingSchool(false)
    }
  }

  const onSubmitTeam = async (values: TeamRegistrationFormValues) => {
    setSubmittingTeam(true)
    setLastIssuedStudents([])
    const teamId = generateUuid()
    const payload = {
      id: teamId,
      school_id: values.school_id,
      group_name: sanitizeText(values.group_name),
      project_title: sanitizeText(values.project_title),
      payment_status: values.payment_status,
      students: values.students.map((st) => ({
        id: generateUuid(),
        student_name: sanitizeText(st.student_name),
        age: Number(st.age),
        standard: sanitizeText(st.standard),
      })),
    }

    try {
      if (isOnline && isSupabaseConfigured) {
        const { data, error } = await supabase.rpc('register_team_public', {
          p_team_id: payload.id,
          p_school_id: payload.school_id,
          p_group_name: payload.group_name,
          p_project_title: payload.project_title,
          p_students: payload.students,
          p_payment_status: payload.payment_status,
        })
        if (error) throw new Error(error.message)

        const res = data as {
          team: { id: string; team_code: string; group_name: string; project_title: string; school_id: string }
          school_name: string
          school_code: string
          teacher_name: string
          students: Array<{
            id: string
            student_name: string
            age: number
            standard: string
            registration_number: string
            pass_token: string
          }>
        }

        const mappedStudents: Student[] = (res.students ?? []).map((st) => ({
          id: st.id,
          registration_number: st.registration_number,
          team_id: res.team.id,
          student_name: st.student_name,
          age: st.age,
          standard: st.standard,
          created_at: new Date().toISOString(),
          pass: {
            id: st.id,
            student_id: st.id,
            pass_token: st.pass_token,
            pdf_path: null,
            status: 'issued',
            verified_at: null,
            verified_by: null,
            issued_at: new Date().toISOString(),
          },
          team: {
            id: res.team.id,
            team_code: res.team.team_code,
            school_id: res.team.school_id,
            group_name: res.team.group_name,
            project_title: res.team.project_title,
            coordinator_id: null,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            school: {
              id: res.team.school_id,
              school_code: res.school_code,
              school_name: res.school_name,
              address: '',
              city: '',
              district: '',
              state: '',
              pin_code: '',
              teacher_name: res.teacher_name,
              teacher_contact: '',
              teacher_email: null,
              coordinator_id: null,
              distribution_status: 'pending',
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            },
          },
        }))

        setLastIssuedStudents(mappedStudents)
        toast({
          type: 'success',
          title: 'Team Registered & Passes Ready!',
          description: `Team ID: ${res.team.team_code}. ${mappedStudents.length} student pass${mappedStudents.length > 1 ? 'es' : ''} generated.`,
        })
      } else {
        await queueTeamOffline(payload)
        toast({
          type: 'info',
          title: 'Team Saved Offline',
          description: `${payload.students.length} student${payload.students.length > 1 ? 's' : ''} queued in IndexedDB. Will auto-sync when online.`,
        })
      }

      teamForm.reset({
        school_id: values.school_id,
        group_name: '',
        project_title: '',
        payment_status: 'unpaid',
        students: [{ student_name: '', age: 14, standard: '9th' }],
      })
    } catch (err) {
      toast({
        type: 'error',
        title: 'Team Registration Failed',
        description: err instanceof Error ? err.message : 'Unable to register team',
      })
    } finally {
      setSubmittingTeam(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-5xl flex-col gap-2.5 px-3.5 py-3 sm:px-4 sm:py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
                <img
                  src={settings.logo_url || '/college-logo.jpg'}
                  alt={settings.organizer_name}
                  className="h-full w-full rounded-lg object-contain"
                />
              </div>
              <div className="min-w-0">
                <h1 className="truncate text-sm font-extrabold text-navy-900 sm:text-lg">
                  {settings.event_title}
                </h1>
                <p className="truncate text-[11px] sm:text-xs text-slate-500">
                  {settings.organizer_name}
                </p>
              </div>
            </div>

            <Button size="sm" variant="default" onClick={onOpenLogin} className="sm:hidden shrink-0">
              <Lock className="h-3.5 w-3.5" />
              Login
            </Button>
          </div>

          <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2">
            <div className="flex items-center gap-2">
              <Badge variant={isOnline ? 'success' : 'warning'}>
                {isOnline ? (
                  <span className="flex items-center gap-1">
                    <Wifi className="h-3 w-3" /> Online
                  </span>
                ) : (
                  <span className="flex items-center gap-1">
                    <WifiOff className="h-3 w-3" /> Offline
                  </span>
                )}
              </Badge>
              <span className="text-[11px] font-medium text-slate-500 sm:hidden">
                {formatDate(settings.event_date)}
              </span>
            </div>

            {pendingCount > 0 && (
              <Button
                size="sm"
                variant="outline"
                onClick={syncNow}
                disabled={!isOnline || syncState === 'syncing'}
                className="h-8 border-amber-300 bg-amber-50 text-amber-900"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncState === 'syncing' ? 'animate-spin' : ''}`} />
                Sync {pendingCount}
              </Button>
            )}

            <Button size="sm" variant="default" onClick={onOpenLogin} className="hidden sm:inline-flex">
              <Lock className="h-3.5 w-3.5" />
              Admin / Staff Login
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-5xl flex-1 px-3 py-4 sm:p-6 space-y-4 sm:space-y-6">
        {/* Step Switcher */}
        <div className="grid grid-cols-2 gap-2 rounded-2xl bg-white p-1.5 border border-slate-200 shadow-xs">
          <button
            type="button"
            onClick={() => setStep('school')}
            className={`flex items-center justify-center gap-1.5 sm:gap-2 rounded-xl py-2.5 sm:py-3 px-2 text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              step === 'school'
                ? 'bg-navy-900 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Building2 className="h-4 w-4 shrink-0" />
            <span>1. School</span>
          </button>
          <button
            type="button"
            onClick={() => setStep('team')}
            className={`flex items-center justify-center gap-1.5 sm:gap-2 rounded-xl py-2.5 sm:py-3 px-2 text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              step === 'team'
                ? 'bg-navy-900 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Users className="h-4 w-4 shrink-0" />
            <span>2. Team (1–3)</span>
          </button>
        </div>

        {/* Step 1: School Registration */}
        {step === 'school' && (
          <Card>
            <CardHeader className="border-b border-slate-100">
              <div className="flex items-center gap-3.5">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white p-1">
                  <img
                    src={settings.logo_url || '/college-logo.jpg'}
                    alt={settings.organizer_name}
                    className="h-full w-full rounded-lg object-contain"
                  />
                </div>
                <div>
                  <CardTitle className="text-lg">School Visit Registration (No Login Needed)</CardTitle>
                  <CardDescription>
                    {settings.organizer_name} · Works online or offline during school visits.
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-4 sm:p-6">
              <form onSubmit={schoolForm.handleSubmit(onSubmitSchool)} className="space-y-5 sm:space-y-6">
                {/* Volunteer / Coordinator Info */}
                <div className="rounded-xl border border-blue-100 bg-blue-50/50 p-4 space-y-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-navy-900">
                    Visiting Volunteer / Coordinator Details
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label>Your Name</Label>
                      <Input
                        placeholder="Student / Coordinator Name"
                        value={volunteerName}
                        onChange={(e) => setVolunteerName(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Your Mobile Number</Label>
                      <Input
                        placeholder="10-digit mobile"
                        maxLength={10}
                        value={volunteerPhone}
                        onChange={(e) => setVolunteerPhone(e.target.value)}
                      />
                    </div>
                  </div>
                </div>

                {/* School Info */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2 space-y-1.5">
                    <Label>School Name *</Label>
                    <Input placeholder="e.g., Vidarbha Public School" {...schoolForm.register('school_name')} />
                    {schoolForm.formState.errors.school_name && (
                      <p className="text-xs text-rose-600">{schoolForm.formState.errors.school_name.message}</p>
                    )}
                  </div>

                  <div className="sm:col-span-2 space-y-1.5">
                    <Label>Complete Address *</Label>
                    <Textarea placeholder="Street, Locality, Landmark" {...schoolForm.register('address')} />
                    {schoolForm.formState.errors.address && (
                      <p className="text-xs text-rose-600">{schoolForm.formState.errors.address.message}</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label>City / Taluka *</Label>
                    <Input placeholder="Badnera" {...schoolForm.register('city')} />
                    {schoolForm.formState.errors.city && (
                      <p className="text-xs text-rose-600">{schoolForm.formState.errors.city.message}</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label>District *</Label>
                    <Input {...schoolForm.register('district')} />
                  </div>

                  <div className="space-y-1.5">
                    <Label>State *</Label>
                    <Input {...schoolForm.register('state')} />
                  </div>

                  <div className="space-y-1.5">
                    <Label>PIN Code *</Label>
                    <Input maxLength={6} placeholder="444701" {...schoolForm.register('pin_code')} />
                    {schoolForm.formState.errors.pin_code && (
                      <p className="text-xs text-rose-600">{schoolForm.formState.errors.pin_code.message}</p>
                    )}
                  </div>
                </div>

                {/* Teacher Info */}
                <div className="grid gap-4 sm:grid-cols-3 border-t border-slate-100 pt-4">
                  <div className="space-y-1.5">
                    <Label>Teacher Representative *</Label>
                    <Input placeholder="Teacher Name" {...schoolForm.register('teacher_name')} />
                    {schoolForm.formState.errors.teacher_name && (
                      <p className="text-xs text-rose-600">{schoolForm.formState.errors.teacher_name.message}</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label>Teacher Contact *</Label>
                    <Input maxLength={10} placeholder="9876543210" {...schoolForm.register('teacher_contact')} />
                    {schoolForm.formState.errors.teacher_contact && (
                      <p className="text-xs text-rose-600">{schoolForm.formState.errors.teacher_contact.message}</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label>Teacher Email (Optional)</Label>
                    <Input type="email" placeholder="teacher@school.edu.in" {...schoolForm.register('teacher_email')} />
                  </div>
                </div>

                <div className="flex justify-end">
                  <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={submittingSchool}>
                    {submittingSchool
                      ? 'Saving School...'
                      : isOnline
                        ? 'Save School & Add Teams →'
                        : 'Save School Offline & Add Teams →'}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        )}

        {/* Step 2: Team Registration */}
        {step === 'team' && (
          <div className="space-y-5">
            {lastIssuedStudents.length > 0 && (
              <Card className="border-emerald-200 bg-emerald-50/70">
                <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600" />
                    <div>
                      <h3 className="font-bold text-emerald-950">
                        Team Registered & {lastIssuedStudents.length} Student Pass{lastIssuedStudents.length > 1 ? 'es' : ''} Issued!
                      </h3>
                      <p className="text-xs text-emerald-800">
                        IDs: {lastIssuedStudents.map((s) => s.registration_number).join(', ')}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="success"
                      onClick={() =>
                        downloadPassesPdf(
                          lastIssuedStudents,
                          settings,
                          `${lastIssuedStudents[0]?.team?.team_code ?? 'Team'}_Passes.pdf`
                        )
                      }
                    >
                      <Download className="h-4 w-4" />
                      Download Pass{lastIssuedStudents.length > 1 ? 'es' : ''} (PDF)
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setLastIssuedStudents([])}>
                      <PlusCircle className="h-4 w-4" />
                      Add Another Team
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            <Card>
              <CardHeader className="border-b border-slate-100">
                <CardTitle className="text-lg">Add Team (1 to 3 Students)</CardTitle>
                <CardDescription>
                  Select the school you just registered and enter 1, 2, or up to 3 team members.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-4 sm:p-6">
                {sessionSchools.length === 0 ? (
                  <div className="py-8 text-center space-y-3">
                    <p className="text-sm text-slate-500">
                      Please register a school first before adding teams.
                    </p>
                    <Button onClick={() => setStep('school')}>Go to School Registration</Button>
                  </div>
                ) : (
                  <form onSubmit={teamForm.handleSubmit(onSubmitTeam)} className="space-y-6">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="sm:col-span-2 space-y-1.5">
                        <Label>School *</Label>
                        <Select {...teamForm.register('school_id')}>
                          <option value="">— Select School —</option>
                          {sessionSchools.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.school_name} ({s.school_code})
                            </option>
                          ))}
                        </Select>
                        {teamForm.formState.errors.school_id && (
                          <p className="text-xs text-rose-600">
                            {teamForm.formState.errors.school_id.message}
                          </p>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <Label>Group / Team Name *</Label>
                        <Input placeholder="e.g., Quantum Innovators" {...teamForm.register('group_name')} />
                        {teamForm.formState.errors.group_name && (
                          <p className="text-xs text-rose-600">
                            {teamForm.formState.errors.group_name.message}
                          </p>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <Label>Project Title *</Label>
                        <Input placeholder="e.g., Smart Solar Tracker" {...teamForm.register('project_title')} />
                        {teamForm.formState.errors.project_title && (
                          <p className="text-xs text-rose-600">
                            {teamForm.formState.errors.project_title.message}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-navy-900">
                        Team Members ({fields.length} / 3)
                      </span>
                      {fields.length < 3 && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => append({ student_name: '', age: 14, standard: '9th' })}
                        >
                          <PlusCircle className="h-3.5 w-3.5" />
                          Add Student
                        </Button>
                      )}
                    </div>

                    {teamForm.formState.errors.students?.root && (
                      <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                        {teamForm.formState.errors.students.root.message}
                      </p>
                    )}

                    <div className="grid gap-4 md:grid-cols-3">
                      {fields.map((field, idx) => {
                        const stErr = teamForm.formState.errors.students?.[idx]
                        return (
                          <div key={field.id} className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-3">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold uppercase tracking-wider text-navy-800">
                                Student {idx + 1}
                              </span>
                              {fields.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => remove(idx)}
                                  className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:text-rose-700 cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  Remove
                                </button>
                              )}
                            </div>
                            <div className="space-y-1">
                              <Label>Full Name *</Label>
                              <Input
                                placeholder="Full Name"
                                {...teamForm.register(`students.${idx}.student_name` as const)}
                              />
                              {stErr?.student_name && (
                                <p className="text-xs text-rose-600">{stErr.student_name.message}</p>
                              )}
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              <div className="space-y-1">
                                <Label>Age</Label>
                                <Input
                                  type="number"
                                  min={5}
                                  max={25}
                                  {...teamForm.register(`students.${idx}.age` as const)}
                                />
                              </div>
                              <div className="space-y-1">
                                <Label>Standard</Label>
                                <Select {...teamForm.register(`students.${idx}.standard` as const)}>
                                  {STANDARDS.map((std) => (
                                    <option key={std} value={std}>
                                      {std}
                                    </option>
                                  ))}
                                </Select>
                              </div>
                            </div>
                          </div>
                        )
                      })}
                    </div>

                    {/* Fee & Payment Status Box */}
                    <div className="flex flex-col gap-4 rounded-xl border border-navy-100 bg-navy-50/50 p-4 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-navy-900">
                          Registration Fee (₹100 / Student)
                        </p>
                        <p className="mt-0.5 text-lg font-extrabold text-navy-900">
                          ₹{fields.length * 100}{' '}
                          <span className="text-xs font-normal text-slate-500">
                            ({fields.length} student{fields.length > 1 ? 's' : ''} × ₹100)
                          </span>
                        </p>
                      </div>
                      <div className="w-full sm:w-52 space-y-1">
                        <Label>Payment Status *</Label>
                        <Select {...teamForm.register('payment_status')}>
                          <option value="unpaid">Unpaid (Pending)</option>
                          <option value="paid">Paid (Cash / Received)</option>
                        </Select>
                      </div>
                    </div>

                    <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 sm:gap-3">
                      <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={() => setStep('school')}>
                        Register Another School
                      </Button>
                      <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={submittingTeam}>
                        {submittingTeam
                          ? 'Submitting Team...'
                          : isOnline
                            ? 'Submit Team & Generate Passes'
                            : 'Save Team Offline'}
                      </Button>
                    </div>
                  </form>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </main>
    </div>
  )
}
