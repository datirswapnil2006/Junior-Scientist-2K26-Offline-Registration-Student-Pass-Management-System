import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { RefreshCw, Settings, Upload, Wifi, WifiOff } from 'lucide-react'
import { eventSettingsSchema, type EventSettingsFormValues } from '@/lib/validation'
import { supabase } from '@/lib/supabase'
import { useApp } from '@/contexts/AppContext'
import { useSync } from '@/contexts/SyncContext'
import { useToast } from '@/components/ui/toast'
import { formatDateTime } from '@/lib/utils'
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
} from '@/components/ui/primitives'

export function SettingsView() {
  const { settings, isAdmin, refreshSettings } = useApp()
  const { isOnline, queueItems, syncState, syncNow, retryFailed } = useSync()
  const { toast } = useToast()

  const [saving, setSaving] = useState(false)
  const [uploadingLogo, setUploadingLogo] = useState(false)

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<EventSettingsFormValues>({
    resolver: zodResolver(eventSettingsSchema),
    defaultValues: {
      event_title: settings.event_title,
      event_subtitle: settings.event_subtitle,
      system_subtitle: settings.system_subtitle,
      organizer_name: settings.organizer_name,
      event_date: settings.event_date,
      venue: settings.venue,
      pass_prefix: settings.pass_prefix,
      logo_url: settings.logo_url ?? '',
    },
  })

  const onSaveSettings = async (values: EventSettingsFormValues) => {
    setSaving(true)
    const { error } = await supabase
      .from('event_settings')
      .update({
        event_title: values.event_title,
        event_subtitle: values.event_subtitle,
        system_subtitle: values.system_subtitle,
        organizer_name: values.organizer_name,
        event_date: values.event_date,
        venue: values.venue,
        pass_prefix: values.pass_prefix,
        logo_url: values.logo_url || null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', 1)

    setSaving(false)
    if (error) {
      toast({ type: 'error', title: 'Settings Update Failed', description: error.message })
    } else {
      await refreshSettings()
      toast({ type: 'success', title: 'Event Settings Saved' })
    }
  }

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploadingLogo(true)
    const ext = file.name.split('.').pop() || 'png'
    const path = `event-logo-${Date.now()}.${ext}`

    const { error } = await supabase.storage.from('event-assets').upload(path, file, {
      upsert: true,
    })

    if (error) {
      toast({ type: 'error', title: 'Logo Upload Failed', description: error.message })
      setUploadingLogo(false)
      return
    }

    const { data } = supabase.storage.from('event-assets').getPublicUrl(path)
    setValue('logo_url', data.publicUrl)
    setUploadingLogo(false)
    toast({ type: 'success', title: 'Logo Uploaded', description: 'Click Save Settings to apply.' })
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Offline Synchronization Status & Queue */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              {isOnline ? (
                <Wifi className="h-5 w-5 text-emerald-600" />
              ) : (
                <WifiOff className="h-5 w-5 text-amber-600" />
              )}
              Offline Sync & PWA Storage
            </CardTitle>
            <CardDescription>
              Offline registrations are stored in IndexedDB and synced idempotently using client UUIDs.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Badge
              variant={
                syncState === 'synced'
                  ? 'success'
                  : syncState === 'syncing'
                    ? 'info'
                    : 'warning'
              }
            >
              {syncState.toUpperCase()}
            </Badge>
            <Button
              size="sm"
              variant="outline"
              onClick={syncNow}
              disabled={!isOnline || syncState === 'syncing' || queueItems.length === 0}
            >
              <RefreshCw className={`h-4 w-4 ${syncState === 'syncing' ? 'animate-spin' : ''}`} />
              Sync Now
            </Button>
            {queueItems.some((q) => q.status === 'failed') && (
              <Button size="sm" variant="destructive" onClick={retryFailed}>
                Retry Failed
              </Button>
            )}
          </div>
        </CardHeader>

        <CardContent className="p-5">
          {queueItems.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {queueItems.map((item) => (
                <div key={item.id} className="flex items-center justify-between py-3 text-sm">
                  <div>
                    <p className="font-semibold text-slate-900">
                      {item.type === 'school'
                        ? (item.payload as any).school_name
                        : `Team: ${(item.payload as any).group_name}`}
                    </p>
                    <p className="text-xs text-slate-500">
                      Queued: {formatDateTime(item.created_at)} · Attempts: {item.attempts}
                    </p>
                    {item.error && <p className="text-xs text-rose-600 mt-0.5">{item.error}</p>}
                  </div>
                  <Badge
                    variant={
                      item.status === 'failed'
                        ? 'danger'
                        : item.status === 'syncing'
                          ? 'info'
                          : 'warning'
                    }
                  >
                    {item.status.toUpperCase()}
                  </Badge>
                </div>
              ))}
            </div>
          ) : (
            <p className="py-4 text-center text-sm text-slate-500">
              All offline records are synchronized with Supabase.
            </p>
          )}
        </CardContent>
      </Card>

      {/* Event Configuration (Admin Only) */}
      {isAdmin && (
        <Card>
          <CardHeader className="border-b border-slate-100">
            <CardTitle className="flex items-center gap-2 text-lg">
              <Settings className="h-5 w-5 text-navy-700" />
              Event & Pass Settings (Admin)
            </CardTitle>
            <CardDescription>
              Configure event title, organizer details, date, venue, and logo displayed across the dashboard and student passes.
            </CardDescription>
          </CardHeader>

          <CardContent className="p-6">
            <form onSubmit={handleSubmit(onSaveSettings)} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Event Title</Label>
                  <Input {...register('event_title')} />
                  {errors.event_title && (
                    <p className="text-xs text-rose-600">{errors.event_title.message}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label>Event Subtitle</Label>
                  <Input {...register('event_subtitle')} />
                  {errors.event_subtitle && (
                    <p className="text-xs text-rose-600">{errors.event_subtitle.message}</p>
                  )}
                </div>

                <div className="sm:col-span-2 space-y-1.5">
                  <Label>System Subtitle</Label>
                  <Input {...register('system_subtitle')} />
                </div>

                <div className="sm:col-span-2 space-y-1.5">
                  <Label>Organizer Name</Label>
                  <Input {...register('organizer_name')} />
                </div>

                <div className="space-y-1.5">
                  <Label>Event Date</Label>
                  <Input type="date" {...register('event_date')} />
                </div>

                <div className="space-y-1.5">
                  <Label>Pass ID Prefix</Label>
                  <Input {...register('pass_prefix')} />
                  {errors.pass_prefix && (
                    <p className="text-xs text-rose-600">{errors.pass_prefix.message}</p>
                  )}
                </div>

                <div className="sm:col-span-2 space-y-1.5">
                  <Label>Event Venue</Label>
                  <Input {...register('venue')} />
                </div>

                <div className="sm:col-span-2 space-y-1.5">
                  <Label>Event Logo URL (or upload below)</Label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Input placeholder="https://..." {...register('logo_url')} />
                    <label className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 shrink-0">
                      <Upload className="h-4 w-4" />
                      {uploadingLogo ? 'Uploading...' : 'Upload Logo'}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={handleLogoUpload}
                      />
                    </label>
                  </div>
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <Button type="submit" size="lg" disabled={saving}>
                  {saving ? 'Saving...' : 'Save Event Settings'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
