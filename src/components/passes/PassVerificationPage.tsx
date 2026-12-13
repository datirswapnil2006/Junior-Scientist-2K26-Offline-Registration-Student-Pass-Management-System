import { useEffect, useState } from 'react'
import { CheckCircle2, ShieldCheck, XCircle, ArrowLeft, Calendar, Building2, Users } from 'lucide-react'
import { isSupabaseConfigured, supabase } from '@/lib/supabase'
import { useApp } from '@/contexts/AppContext'
import { formatDate, formatDateTime } from '@/lib/utils'
import { Badge, Button, Card, CardContent } from '@/components/ui/primitives'

interface VerificationResult {
  valid: boolean
  reason?: string
  status?: 'issued' | 'verified' | 'revoked'
  registration_number?: string
  team_code?: string
  group_name?: string
  school_name?: string
  issued_at?: string
  verified_at?: string | null
  event_title?: string
  organizer_name?: string
  event_date?: string
}

export function PassVerificationPage({
  token,
  onBackToApp,
}: {
  token: string
  onBackToApp: () => void
}) {
  const { user, profile } = useApp()
  const [loading, setLoading] = useState(true)
  const [result, setResult] = useState<VerificationResult | null>(null)
  const [verifying, setVerifying] = useState(false)
  const [actionMessage, setActionMessage] = useState<string | null>(null)

  const fetchVerification = async () => {
    if (!isSupabaseConfigured) {
      setResult({ valid: false, reason: 'Supabase is not configured.' })
      setLoading(false)
      return
    }
    setLoading(true)
    const { data, error } = await supabase.rpc('verify_pass_public', { p_token: token })
    if (error) {
      setResult({ valid: false, reason: error.message })
    } else {
      setResult(data as VerificationResult)
    }
    setLoading(false)
  }

  useEffect(() => {
    fetchVerification()
  }, [token])

  const handleStaffVerify = async () => {
    setVerifying(true)
    setActionMessage(null)
    const { error } = await supabase.rpc('mark_pass_verified', { p_token: token })
    setVerifying(false)
    if (error) {
      setActionMessage(`Error: ${error.message}`)
    } else {
      setActionMessage('Pass checked in and marked as VERIFIED.')
      await fetchVerification()
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/40 to-slate-100 flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md space-y-4">
        <div className="text-center">
          <Badge variant="default" className="mb-2">Official Pass Verification</Badge>
          <h1 className="text-xl font-extrabold text-navy-900">
            {result?.event_title ?? 'Junior Scientist 2K26'}
          </h1>
          <p className="text-xs text-slate-500">
            {result?.organizer_name ?? 'Prof. Ram Meghe Institute of Technology and Research, Badnera-Amravati'}
          </p>
        </div>

        <Card className="overflow-hidden shadow-lg">
          {loading ? (
            <CardContent className="p-8 text-center text-sm text-slate-500">
              Verifying pass token...
            </CardContent>
          ) : result?.valid ? (
            <>
              <div
                className={`p-5 text-white flex items-center gap-3 ${
                  result.status === 'verified' ? 'bg-emerald-600' : 'bg-navy-900'
                }`}
              >
                <CheckCircle2 className="h-8 w-8 shrink-0" />
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider opacity-85">
                    {result.status === 'verified' ? 'Verified & Checked In' : 'Valid Entry Pass'}
                  </p>
                  <p className="text-lg font-bold font-mono">{result.registration_number}</p>
                </div>
              </div>

              <CardContent className="p-6 space-y-4">
                <div className="space-y-3 text-sm">
                  <div className="flex items-start gap-2.5">
                    <Building2 className="mt-0.5 h-4 w-4 text-slate-400 shrink-0" />
                    <div>
                      <p className="text-xs text-slate-500">School</p>
                      <p className="font-semibold text-slate-900">{result.school_name}</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <Users className="mt-0.5 h-4 w-4 text-slate-400 shrink-0" />
                    <div>
                      <p className="text-xs text-slate-500">Team</p>
                      <p className="font-semibold text-slate-900">
                        {result.group_name} ({result.team_code})
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <Calendar className="mt-0.5 h-4 w-4 text-slate-400 shrink-0" />
                    <div>
                      <p className="text-xs text-slate-500">Event Date</p>
                      <p className="font-semibold text-slate-900">{formatDate(result.event_date)}</p>
                    </div>
                  </div>
                </div>

                {result.verified_at && (
                  <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800">
                    Checked in at: <strong>{formatDateTime(result.verified_at)}</strong>
                  </div>
                )}

                {actionMessage && (
                  <div className="rounded-lg bg-blue-50 border border-blue-200 p-3 text-xs text-blue-900">
                    {actionMessage}
                  </div>
                )}

                {user && profile && result.status !== 'verified' && (
                  <Button
                    className="w-full"
                    variant="success"
                    onClick={handleStaffVerify}
                    disabled={verifying}
                  >
                    <ShieldCheck className="h-4 w-4" />
                    {verifying ? 'Checking In...' : 'Staff Check-In: Mark Verified'}
                  </Button>
                )}

                <p className="text-[11px] text-center text-slate-400">
                  For privacy protection, student personal details are hidden on public QR scans.
                </p>
              </CardContent>
            </>
          ) : (
            <CardContent className="p-8 text-center space-y-3">
              <XCircle className="mx-auto h-12 w-12 text-rose-500" />
              <h2 className="text-lg font-bold text-slate-900">Invalid or Revoked Pass</h2>
              <p className="text-sm text-slate-500">
                {result?.reason ?? 'This QR pass could not be verified.'}
              </p>
            </CardContent>
          )}
        </Card>

        <div className="text-center">
          <Button variant="ghost" size="sm" onClick={onBackToApp}>
            <ArrowLeft className="h-4 w-4" />
            Go to Registration Dashboard
          </Button>
        </div>
      </div>
    </div>
  )
}
