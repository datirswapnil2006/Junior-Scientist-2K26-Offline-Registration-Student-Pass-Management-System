import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { PlusCircle, Shield, UserCheck, UserX } from 'lucide-react'
import { coordinatorCreateSchema, type CoordinatorCreateFormValues } from '@/lib/validation'
import { supabase } from '@/lib/supabase'
import { formatDate } from '@/lib/utils'
import { useToast } from '@/components/ui/toast'
import type { Profile } from '@/types/database'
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

interface CoordinatorManagementViewProps {
  coordinators: Profile[]
  onReload: () => Promise<void>
}

export function CoordinatorManagementView({
  coordinators,
  onReload,
}: CoordinatorManagementViewProps) {
  const { toast } = useToast()
  const [modalOpen, setModalOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CoordinatorCreateFormValues>({
    resolver: zodResolver(coordinatorCreateSchema),
    defaultValues: { role: 'coordinator' },
  })

  const onCreateCoordinator = async (values: CoordinatorCreateFormValues) => {
    setSubmitting(true)
    try {
      const { data, error } = await supabase.functions.invoke('create-coordinator', {
        body: {
          full_name: values.full_name,
          email: values.email,
          phone: values.phone || null,
          password: values.password,
          role: values.role,
        },
      })
      if (error) throw new Error(error.message)
      if ((data as any)?.error) throw new Error((data as any).error)

      toast({
        type: 'success',
        title: 'Account Created',
        description: `${values.full_name} (${values.role}) can now sign in.`,
      })
      setModalOpen(false)
      reset({ role: 'coordinator' })
      await onReload()
    } catch (err) {
      toast({
        type: 'error',
        title: 'Creation Failed',
        description:
          err instanceof Error
            ? err.message
            : 'Ensure the create-coordinator Edge Function is deployed.',
      })
    } finally {
      setSubmitting(false)
    }
  }

  const toggleActive = async (coord: Profile) => {
    const { error } = await supabase
      .from('profiles')
      .update({ is_active: !coord.is_active })
      .eq('id', coord.id)
    if (error) {
      toast({ type: 'error', title: 'Update Failed', description: error.message })
    } else {
      toast({
        type: 'success',
        title: coord.is_active ? 'Coordinator Deactivated' : 'Coordinator Activated',
      })
      await onReload()
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Shield className="h-5 w-5 text-navy-700" />
              Coordinator & Staff Management
            </CardTitle>
            <CardDescription>
              Create coordinator login accounts and manage active access permissions.
            </CardDescription>
          </div>
          <Button onClick={() => setModalOpen(true)}>
            <PlusCircle className="h-4 w-4" />
            Add Coordinator
          </Button>
        </CardHeader>

        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
                  <th className="py-3 pr-4">Full Name</th>
                  <th className="py-3 pr-4">Email</th>
                  <th className="py-3 pr-4">Phone</th>
                  <th className="py-3 pr-4">Role</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 pr-4">Created</th>
                  <th className="py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {coordinators.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-4 font-semibold text-slate-900">{c.full_name}</td>
                    <td className="py-3 pr-4 text-xs text-slate-600">{c.email}</td>
                    <td className="py-3 pr-4 font-mono text-xs text-slate-600">
                      {c.phone ?? '—'}
                    </td>
                    <td className="py-3 pr-4">
                      <Badge variant={c.role === 'admin' ? 'default' : 'info'}>
                        {c.role.toUpperCase()}
                      </Badge>
                    </td>
                    <td className="py-3 pr-4">
                      <Badge variant={c.is_active ? 'success' : 'danger'}>
                        {c.is_active ? 'ACTIVE' : 'DISABLED'}
                      </Badge>
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-500">{formatDate(c.created_at)}</td>
                    <td className="py-3 text-right">
                      <Button size="sm" variant="outline" onClick={() => toggleActive(c)}>
                        {c.is_active ? (
                          <>
                            <UserX className="h-3.5 w-3.5 text-rose-600" />
                            Disable
                          </>
                        ) : (
                          <>
                            <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                            Activate
                          </>
                        )}
                      </Button>
                    </td>
                  </tr>
                ))}
                {coordinators.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-sm text-slate-400">
                      No coordinator profiles found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Create Coordinator Account"
        description="Creates an authenticated Supabase user via the secure create-coordinator Edge Function."
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSubmit(onCreateCoordinator)} className="space-y-4">
          <div className="space-y-1.5">
            <Label>Full Name *</Label>
            <Input placeholder="Prof. Rajesh Deshmukh" {...register('full_name')} />
            {errors.full_name && <p className="text-xs text-rose-600">{errors.full_name.message}</p>}
          </div>

          <div className="space-y-1.5">
            <Label>Email Address *</Label>
            <Input type="email" placeholder="coordinator@prmitr.ac.in" {...register('email')} />
            {errors.email && <p className="text-xs text-rose-600">{errors.email.message}</p>}
          </div>

          <div className="space-y-1.5">
            <Label>Phone Number (Optional)</Label>
            <Input maxLength={10} placeholder="9876543210" {...register('phone')} />
            {errors.phone && <p className="text-xs text-rose-600">{errors.phone.message}</p>}
          </div>

          <div className="space-y-1.5">
            <Label>Initial Password *</Label>
            <Input type="password" placeholder="Min 8 characters" {...register('password')} />
            {errors.password && <p className="text-xs text-rose-600">{errors.password.message}</p>}
          </div>

          <div className="space-y-1.5">
            <Label>Role</Label>
            <Select {...register('role')}>
              <option value="coordinator">Coordinator</option>
              <option value="admin">Admin</option>
            </Select>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Creating...' : 'Create Account'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
