import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { AlertTriangle, Building2, CheckCircle2, CloudOff, User, Users } from 'lucide-react'
import { schoolSchema, type SchoolFormValues } from '@/lib/validation'
import { supabase } from '@/lib/supabase'
import { generateUuid, sanitizeText } from '@/lib/utils'
import { useApp } from '@/contexts/AppContext'
import { useSync } from '@/contexts/SyncContext'
import { useToast } from '@/components/ui/toast'
import type { NavTab, School } from '@/types/database'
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
  Textarea,
} from '@/components/ui/primitives'

interface SchoolRegistrationFormProps {
  existingSchools: School[]
  onSuccess: () => Promise<void>
  onProceedToTeam: (schoolId: string) => void
  onNavigate: (tab: NavTab) => void
}

export function SchoolRegistrationForm({
  existingSchools,
  onSuccess,
  onProceedToTeam,
  onNavigate,
}: SchoolRegistrationFormProps) {
  const { profile } = useApp()
  const { isOnline, queueSchoolOffline } = useSync()
  const { toast } = useToast()

  const [submitting, setSubmitting] = useState(false)
  const [registeredSchool, setRegisteredSchool] = useState<{
    id: string
    name: string
    code: string
    offline: boolean
  } | null>(null)

  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors },
  } = useForm<SchoolFormValues>({
    resolver: zodResolver(schoolSchema),
    defaultValues: {
      state: 'Maharashtra',
      district: 'Amravati',
    },
  })

  const watchedName = watch('school_name') ?? ''
  const watchedPin = watch('pin_code') ?? ''

  const potentialDuplicate = useMemo(() => {
    const normName = watchedName.trim().toLowerCase()
    const normPin = watchedPin.trim()
    if (normName.length < 3) return null
    return existingSchools.find(
      (s) =>
        s.school_name.trim().toLowerCase() === normName ||
        (normPin.length === 6 &&
          s.pin_code.trim() === normPin &&
          s.school_name.trim().toLowerCase().includes(normName.slice(0, 6)))
    )
  }, [watchedName, watchedPin, existingSchools])

  const onSubmit = async (values: SchoolFormValues) => {
    if (potentialDuplicate && potentialDuplicate.school_name.trim().toLowerCase() === values.school_name.trim().toLowerCase() && potentialDuplicate.pin_code.trim() === values.pin_code.trim()) {
      toast({
        type: 'error',
        title: 'Duplicate School Detected',
        description: `${potentialDuplicate.school_name} (${potentialDuplicate.pin_code}) is already registered.`,
      })
      return
    }

    setSubmitting(true)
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
    }

    try {
      if (isOnline) {
        const { data, error } = await supabase.rpc('register_school_idempotent', {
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
        })
        if (error) throw new Error(error.message)

        const created = data as School
        setRegisteredSchool({
          id: created.id,
          name: created.school_name,
          code: created.school_code,
          offline: false,
        })
        toast({
          type: 'success',
          title: 'School Registered Successfully',
          description: `Assigned School ID: ${created.school_code}`,
        })
      } else {
        await queueSchoolOffline(payload)
        setRegisteredSchool({
          id: payload.id,
          name: payload.school_name,
          code: 'OFFLINE-PENDING',
          offline: true,
        })
        toast({
          type: 'info',
          title: 'Saved Offline to IndexedDB',
          description: 'School will automatically sync when internet connection returns.',
        })
      }

      await onSuccess()
      reset({ state: 'Maharashtra', district: 'Amravati' })
    } catch (err) {
      toast({
        type: 'error',
        title: 'Registration Failed',
        description: err instanceof Error ? err.message : 'Unable to register school',
      })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {registeredSchool && (
        <Card className="border-emerald-200 bg-emerald-50/70">
          <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600" />
              <div>
                <h3 className="font-bold text-emerald-950">
                  {registeredSchool.name} Registered!
                </h3>
                <p className="text-sm text-emerald-800">
                  School ID:{' '}
                  <span className="font-mono font-semibold">{registeredSchool.code}</span>
                  {registeredSchool.offline && ' (Queued offline – ready for team additions)'}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => onProceedToTeam(registeredSchool.id)}>
                <Users className="h-4 w-4" />
                Add Team Now
              </Button>
              <Button size="sm" variant="outline" onClick={() => onNavigate('school-management')}>
                View Schools
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="border-b border-slate-100">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Building2 className="h-5 w-5 text-navy-700" />
                School Registration Form
              </CardTitle>
              <CardDescription>
                Register a school during physical visit. Works seamlessly online or offline.
              </CardDescription>
            </div>
            <Badge variant={isOnline ? 'success' : 'warning'}>
              {isOnline ? 'Online Mode' : (
                <span className="flex items-center gap-1">
                  <CloudOff className="h-3 w-3" /> Offline Draft Mode
                </span>
              )}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="p-6">
          {potentialDuplicate && (
            <div className="mb-5 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div>
                <p className="font-semibold">Potential Duplicate School Found</p>
                <p>
                  Existing record: <strong>{potentialDuplicate.school_name}</strong> ({potentialDuplicate.city},{' '}
                  {potentialDuplicate.pin_code}) — Code:{' '}
                  <span className="font-mono">{potentialDuplicate.school_code}</span>. You can add teams directly to it instead.
                </p>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
            {/* School Information */}
            <div className="space-y-4">
              <h4 className="text-sm font-bold uppercase tracking-wider text-navy-900 border-b border-slate-100 pb-2">
                1. School Information
              </h4>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2 space-y-1.5">
                  <Label htmlFor="school_name">School Name *</Label>
                  <Input
                    id="school_name"
                    placeholder="e.g., Vidarbha Public School, Amravati"
                    {...register('school_name')}
                  />
                  {errors.school_name && (
                    <p className="text-xs text-rose-600">{errors.school_name.message}</p>
                  )}
                </div>

                <div className="sm:col-span-2 space-y-1.5">
                  <Label htmlFor="address">Complete Address *</Label>
                  <Textarea
                    id="address"
                    placeholder="Street, Locality, Landmark"
                    {...register('address')}
                  />
                  {errors.address && (
                    <p className="text-xs text-rose-600">{errors.address.message}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="city">City / Taluka *</Label>
                  <Input id="city" placeholder="e.g., Badnera" {...register('city')} />
                  {errors.city && <p className="text-xs text-rose-600">{errors.city.message}</p>}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="district">District *</Label>
                  <Input id="district" placeholder="e.g., Amravati" {...register('district')} />
                  {errors.district && (
                    <p className="text-xs text-rose-600">{errors.district.message}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="state">State *</Label>
                  <Input id="state" placeholder="e.g., Maharashtra" {...register('state')} />
                  {errors.state && <p className="text-xs text-rose-600">{errors.state.message}</p>}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="pin_code">PIN Code *</Label>
                  <Input id="pin_code" maxLength={6} placeholder="444701" {...register('pin_code')} />
                  {errors.pin_code && (
                    <p className="text-xs text-rose-600">{errors.pin_code.message}</p>
                  )}
                </div>
              </div>
            </div>

            {/* Teacher Information */}
            <div className="space-y-4">
              <h4 className="text-sm font-bold uppercase tracking-wider text-navy-900 border-b border-slate-100 pb-2">
                2. Teacher Representative Information
              </h4>
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="teacher_name">Teacher Representative Name *</Label>
                  <Input
                    id="teacher_name"
                    placeholder="Prof. / Mr. / Ms. Full Name"
                    {...register('teacher_name')}
                  />
                  {errors.teacher_name && (
                    <p className="text-xs text-rose-600">{errors.teacher_name.message}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="teacher_contact">Contact Number *</Label>
                  <Input
                    id="teacher_contact"
                    maxLength={10}
                    placeholder="9876543210"
                    {...register('teacher_contact')}
                  />
                  {errors.teacher_contact && (
                    <p className="text-xs text-rose-600">{errors.teacher_contact.message}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="teacher_email">Email Address (Optional)</Label>
                  <Input
                    id="teacher_email"
                    type="email"
                    placeholder="teacher@school.edu.in"
                    {...register('teacher_email')}
                  />
                  {errors.teacher_email && (
                    <p className="text-xs text-rose-600">{errors.teacher_email.message}</p>
                  )}
                </div>
              </div>
            </div>

            {/* Coordinator Auto-Assignment */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2.5 text-sm">
                <User className="h-4 w-4 text-navy-700" />
                <span className="text-slate-600">Assigned Coordinator:</span>
                <span className="font-semibold text-slate-900">{profile?.full_name ?? 'Current User'}</span>
              </div>
              <span className="text-xs text-slate-500">
                Timestamp & unique School ID assigned automatically
              </span>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <Button type="button" variant="outline" onClick={() => reset()}>
                Clear Form
              </Button>
              <Button type="submit" size="lg" disabled={submitting}>
                {submitting
                  ? 'Saving School...'
                  : isOnline
                    ? 'Register School'
                    : 'Save School Offline'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
