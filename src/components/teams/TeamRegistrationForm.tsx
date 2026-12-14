import { useEffect, useState } from 'react'
import { useFieldArray, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { CheckCircle2, CloudOff, Edit2, PlusCircle, Ticket, Trash2, Users } from 'lucide-react'
import { teamRegistrationSchema, type TeamRegistrationFormValues } from '@/lib/validation'
import { supabase } from '@/lib/supabase'
import { generateUuid, sanitizeText } from '@/lib/utils'
import { useSync } from '@/contexts/SyncContext'
import { useToast } from '@/components/ui/toast'
import type { NavTab, PaymentStatus, School, Team } from '@/types/database'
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

interface TeamRegistrationFormProps {
  schools: School[]
  teams: Team[]
  initialSchoolId?: string | null
  onSuccess: () => Promise<void>
  onNavigate: (tab: NavTab) => void
}

const STANDARDS = [
  '5th', '6th', '7th', '8th', '9th', '10th', '11th', '12th',
]

export function TeamRegistrationForm({
  schools,
  teams,
  initialSchoolId,
  onSuccess,
  onNavigate,
}: TeamRegistrationFormProps) {
  const { isOnline, queueTeamOffline } = useSync()
  const { toast } = useToast()

  const [submitting, setSubmitting] = useState(false)
  const [lastCreatedTeam, setLastCreatedTeam] = useState<{
    teamCode: string
    groupName: string
    offline: boolean
  } | null>(null)
  const [editingTeam, setEditingTeam] = useState<Team | null>(null)
  const [editGroupName, setEditGroupName] = useState('')
  const [editProjectTitle, setEditProjectTitle] = useState('')
  const [editPaymentStatus, setEditPaymentStatus] = useState<PaymentStatus>('unpaid')
  const [savingEdit, setSavingEdit] = useState(false)

  const {
    register,
    control,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm<TeamRegistrationFormValues>({
    resolver: zodResolver(teamRegistrationSchema) as any,
    defaultValues: {
      school_id: initialSchoolId || '',
      group_name: '',
      project_title: '',
      payment_status: 'unpaid',
      students: [{ student_name: '', age: 14, standard: '9th' }],
    },
  })

  const { fields, append, remove } = useFieldArray({
    control,
    name: 'students',
  })

  useEffect(() => {
    if (initialSchoolId) {
      setValue('school_id', initialSchoolId)
    }
  }, [initialSchoolId, setValue])

  const selectedSchoolId = watch('school_id')
  const schoolTeams = teams.filter((t) => t.school_id === selectedSchoolId)

  const onSubmit = async (values: TeamRegistrationFormValues) => {
    // Prevent duplicate group name in the same school
    const dup = schoolTeams.find(
      (t) => t.group_name.trim().toLowerCase() === values.group_name.trim().toLowerCase()
    )
    if (dup) {
      toast({
        type: 'error',
        title: 'Duplicate Team Name',
        description: `Team "${dup.group_name}" is already registered for this school.`,
      })
      return
    }

    setSubmitting(true)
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
      if (isOnline) {
        const { data, error } = await supabase.rpc('register_team_with_students', {
          p_team_id: payload.id,
          p_school_id: payload.school_id,
          p_group_name: payload.group_name,
          p_project_title: payload.project_title,
          p_students: payload.students,
          p_payment_status: payload.payment_status,
        })
        if (error) throw new Error(error.message)

        const teamCode = (data as any)?.team?.team_code ?? 'TM-26'
        setLastCreatedTeam({
          teamCode,
          groupName: payload.group_name,
          offline: false,
        })
        toast({
          type: 'success',
          title: 'Team & 3 Student Passes Created',
          description: `Team ID: ${teamCode}. Registration IDs & QR passes generated.`,
        })
      } else {
        await queueTeamOffline(payload)
        setLastCreatedTeam({
          teamCode: 'OFFLINE-PENDING',
          groupName: payload.group_name,
          offline: true,
        })
        toast({
          type: 'info',
          title: 'Team Saved Offline',
          description: '3 students queued in IndexedDB. Passes will be issued upon sync.',
        })
      }

      await onSuccess()
      reset({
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
      setSubmitting(false)
    }
  }

  const handleSaveTeamEdit = async () => {
    if (!editingTeam || !editGroupName.trim() || !editProjectTitle.trim()) return
    setSavingEdit(true)
    const { error } = await supabase
      .from('teams')
      .update({
        group_name: sanitizeText(editGroupName),
        project_title: sanitizeText(editProjectTitle),
        payment_status: editPaymentStatus,
      })
      .eq('id', editingTeam.id)
    setSavingEdit(false)
    if (error) {
      toast({ type: 'error', title: 'Update Failed', description: error.message })
    } else {
      toast({ type: 'success', title: 'Team Updated' })
      setEditingTeam(null)
      await onSuccess()
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {lastCreatedTeam && (
        <Card className="border-emerald-200 bg-emerald-50/70">
          <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600" />
              <div>
                <h3 className="font-bold text-emerald-950">
                  Team "{lastCreatedTeam.groupName}" Registered!
                </h3>
                <p className="text-sm text-emerald-800">
                  Team ID: <span className="font-mono font-semibold">{lastCreatedTeam.teamCode}</span> · 3 students recorded
                  {lastCreatedTeam.offline ? ' (Pending sync)' : ' & passes generated'}.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => setLastCreatedTeam(null)}>
                <PlusCircle className="h-4 w-4" />
                Add Another Team
              </Button>
              {!lastCreatedTeam.offline && (
                <Button size="sm" onClick={() => onNavigate('student-passes')}>
                  <Ticket className="h-4 w-4" />
                  Download Passes
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="border-b border-slate-100">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Users className="h-5 w-5 text-navy-700" />
                Team Registration (1 to 3 Students)
              </CardTitle>
              <CardDescription>
                Add 1, 2, or up to 3 students per team. Passes are generated automatically.
              </CardDescription>
            </div>
            <Badge variant={isOnline ? 'success' : 'warning'}>
              {isOnline ? 'Online Mode' : (
                <span className="flex items-center gap-1">
                  <CloudOff className="h-3 w-3" /> Offline Mode
                </span>
              )}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="p-6">
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
            {/* School & Team Info */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2 space-y-1.5">
                <Label htmlFor="team-school">Select Registered School *</Label>
                <Select id="team-school" {...register('school_id')}>
                  <option value="">— Choose a School —</option>
                  {schools.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.school_name} ({s.city}) — {s.school_code}
                    </option>
                  ))}
                </Select>
                {errors.school_id && (
                  <p className="text-xs text-rose-600">{errors.school_id.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="group_name">Group / Team Name *</Label>
                <Input
                  id="group_name"
                  placeholder="e.g., Quantum Innovators"
                  {...register('group_name')}
                />
                {errors.group_name && (
                  <p className="text-xs text-rose-600">{errors.group_name.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="project_title">Project Title *</Label>
                <Input
                  id="project_title"
                  placeholder="e.g., Solar-Powered Smart Irrigation"
                  {...register('project_title')}
                />
                {errors.project_title && (
                  <p className="text-xs text-rose-600">{errors.project_title.message}</p>
                )}
              </div>
            </div>

            {/* 1 to 3 Students Section */}
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                <h4 className="text-sm font-bold uppercase tracking-wider text-navy-900">
                  Team Members ({fields.length} / 3)
                </h4>
                <div className="flex items-center gap-2">
                  <Badge variant="default">1–3 Students</Badge>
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
              </div>

              {errors.students?.root && (
                <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                  {errors.students.root.message}
                </p>
              )}

              <div className="grid gap-4 md:grid-cols-3">
                {fields.map((field, idx) => {
                  const stErrors = errors.students?.[idx]
                  return (
                    <div
                      key={field.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider text-navy-800">
                          Student {idx + 1}
                        </span>
                        {fields.length > 1 ? (
                          <button
                            type="button"
                            onClick={() => remove(idx)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:text-rose-700 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Remove
                          </button>
                        ) : (
                          <span className="text-[11px] font-medium text-slate-400">Required</span>
                        )}
                      </div>

                      <div className="space-y-1">
                        <Label htmlFor={`st-name-${idx}`}>Full Name *</Label>
                        <Input
                          id={`st-name-${idx}`}
                          placeholder="Student Full Name"
                          {...register(`students.${idx}.student_name` as const)}
                        />
                        {stErrors?.student_name && (
                          <p className="text-xs text-rose-600">{stErrors.student_name.message}</p>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="space-y-1">
                          <Label htmlFor={`st-age-${idx}`}>Age *</Label>
                          <Input
                            id={`st-age-${idx}`}
                            type="number"
                            min={5}
                            max={25}
                            {...register(`students.${idx}.age` as const)}
                          />
                          {stErrors?.age && (
                            <p className="text-xs text-rose-600">{stErrors.age.message}</p>
                          )}
                        </div>

                        <div className="space-y-1">
                          <Label htmlFor={`st-std-${idx}`}>Standard *</Label>
                          <Select
                            id={`st-std-${idx}`}
                            {...register(`students.${idx}.standard` as const)}
                          >
                            {STANDARDS.map((std) => (
                              <option key={std} value={std}>
                                {std}
                              </option>
                            ))}
                          </Select>
                          {stErrors?.standard && (
                            <p className="text-xs text-rose-600">{stErrors.standard.message}</p>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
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
                <Label htmlFor="team-payment-status">Payment Status *</Label>
                <Select id="team-payment-status" {...register('payment_status')}>
                  <option value="unpaid">Unpaid (Pending)</option>
                  <option value="paid">Paid (Cash / Received)</option>
                </Select>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <Button type="button" variant="outline" onClick={() => reset()}>
                Reset
              </Button>
              <Button type="submit" size="lg" disabled={submitting || schools.length === 0}>
                {submitting
                  ? 'Registering Team...'
                  : isOnline
                    ? `Submit Team & Generate ${fields.length} Pass${fields.length > 1 ? 'es' : ''}`
                    : 'Save Team Offline'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Existing Teams for Selected School */}
      {selectedSchoolId && (
        <Card>
          <CardHeader>
            <CardTitle>Teams Registered for Selected School ({schoolTeams.length})</CardTitle>
            <CardDescription>
              You can add multiple teams to the same school or edit team details below.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {schoolTeams.length > 0 ? (
              <div className="divide-y divide-slate-100">
                {schoolTeams.map((t) => (
                  <div
                    key={t.id}
                    className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-900">{t.group_name}</span>
                        <Badge variant={t.sync_status === 'synced' ? 'info' : 'warning'} className="font-mono">
                          {t.team_code}
                        </Badge>
                        <Badge variant={t.payment_status === 'paid' ? 'success' : 'warning'}>
                          {(t.payment_status ?? 'unpaid').toUpperCase()}
                          {t.fee_amount ? ` · ₹${t.fee_amount}` : ''}
                        </Badge>
                      </div>
                      <p className="text-xs text-slate-500">Project: {t.project_title}</p>
                    </div>
                    {t.sync_status === 'synced' && isOnline && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setEditingTeam(t)
                          setEditGroupName(t.group_name)
                          setEditProjectTitle(t.project_title)
                          setEditPaymentStatus(t.payment_status ?? 'unpaid')
                        }}
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                        Edit Team
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="py-4 text-center text-sm text-slate-400">
                No teams added for this school yet.
              </p>
            )}
          </CardContent>
        </Card>
      )}

      <Modal
        open={Boolean(editingTeam)}
        onClose={() => setEditingTeam(null)}
        title="Edit Team Details"
        description={`Team ID: ${editingTeam?.team_code ?? ''}`}
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>Group Name</Label>
            <Input value={editGroupName} onChange={(e) => setEditGroupName(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Project Title</Label>
            <Input value={editProjectTitle} onChange={(e) => setEditProjectTitle(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Payment Status</Label>
            <Select
              value={editPaymentStatus}
              onChange={(e) => setEditPaymentStatus(e.target.value as PaymentStatus)}
            >
              <option value="unpaid">Unpaid (Pending)</option>
              <option value="paid">Paid (Received)</option>
            </Select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setEditingTeam(null)}>
              Cancel
            </Button>
            <Button onClick={handleSaveTeamEdit} disabled={savingEdit}>
              {savingEdit ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
