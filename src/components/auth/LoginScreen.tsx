import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Lock, Mail, AlertTriangle, ShieldCheck } from 'lucide-react'
import { loginSchema, type LoginFormValues } from '@/lib/validation'
import { isSupabaseConfigured, supabase } from '@/lib/supabase'
import { useApp } from '@/contexts/AppContext'
import { Button, Card, CardContent, Input, Label } from '@/components/ui/primitives'

export function LoginScreen({ onBack }: { onBack?: () => void }) {
  const { settings } = useApp()
  const [authError, setAuthError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  })

  const onSubmit = async (values: LoginFormValues) => {
    setAuthError(null)
    if (!isSupabaseConfigured) {
      setAuthError('Supabase environment variables are not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.')
      return
    }
    setSubmitting(true)
    const { error } = await supabase.auth.signInWithPassword({
      email: values.email,
      password: values.password,
    })
    setSubmitting(false)
    if (error) {
      setAuthError(error.message)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/40 to-slate-100 flex flex-col justify-center px-4 py-10">
      <div className="mx-auto w-full max-w-md space-y-6">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-slate-200 bg-white p-1.5 shadow-md">
            <img
              src={settings.logo_url || '/college-logo.jpg'}
              alt={settings.event_title}
              className="h-full w-full rounded-xl object-contain"
            />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-navy-900">
            {settings.event_title}
          </h1>
          <p className="text-sm font-medium text-navy-700">
            {settings.system_subtitle}
          </p>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            {settings.organizer_name}
          </p>
        </div>

        {!isSupabaseConfigured && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 flex gap-3">
            <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <p className="font-semibold">Supabase Configuration Required</p>
              <p className="mt-1 text-amber-800">
                Copy <code className="rounded bg-amber-100 px-1 py-0.5">.env.example</code> to{' '}
                <code className="rounded bg-amber-100 px-1 py-0.5">.env</code>, add your Supabase URL and Anon Key, and run{' '}
                <code className="rounded bg-amber-100 px-1 py-0.5">supabase/migrations/001_initial_schema.sql</code>.
              </p>
            </div>
          </div>
        )}

        <Card className="border-slate-200/90 shadow-lg shadow-navy-900/5">
          <CardContent className="p-6 sm:p-8 space-y-5">
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-slate-900">Coordinator & Admin Sign In</h2>
              <p className="text-xs text-slate-500">
                Sign in with your assigned institutional credentials to register schools and issue passes.
              </p>
            </div>

            {authError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                {authError}
              </div>
            )}

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="login-email">Email Address</Label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <Input
                    id="login-email"
                    type="email"
                    placeholder="coordinator@prmitr.ac.in"
                    className="pl-9"
                    {...register('email')}
                  />
                </div>
                {errors.email && (
                  <p className="text-xs text-rose-600">{errors.email.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="login-password">Password</Label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <Input
                    id="login-password"
                    type="password"
                    placeholder="••••••••"
                    className="pl-9"
                    {...register('password')}
                  />
                </div>
                {errors.password && (
                  <p className="text-xs text-rose-600">{errors.password.message}</p>
                )}
              </div>

              <Button type="submit" className="w-full" size="lg" disabled={submitting}>
                {submitting ? 'Signing in...' : 'Sign In to Dashboard'}
              </Button>
            </form>

            <div className="flex items-center justify-center gap-2 pt-2 border-t border-slate-100 text-xs text-slate-500">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <span>Protected by Supabase Auth & Row-Level Security</span>
            </div>
            {onBack && (
              <Button type="button" variant="ghost" size="sm" className="w-full" onClick={onBack}>
                ← Back to Field Registration Form
              </Button>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
