export type UserRole = 'admin' | 'coordinator'

export type SyncStatus = 'pending' | 'syncing' | 'synced' | 'failed'

export type DistributionStatus = 'pending' | 'downloaded' | 'shared' | 'confirmed'

export type PaymentStatus = 'paid' | 'unpaid'

export type PassStatus = 'issued' | 'verified' | 'revoked'

export type NavTab =
  | 'dashboard'
  | 'school-registration'
  | 'school-management'
  | 'team-registration'
  | 'student-management'
  | 'student-passes'
  | 'excel-export'
  | 'coordinator-management'
  | 'settings'

export interface Profile {
  id: string
  full_name: string
  email: string
  phone: string | null
  role: UserRole
  is_active: boolean
  created_at: string
}

export interface EventSettings {
  id: number
  event_title: string
  event_subtitle: string
  system_subtitle: string
  organizer_name: string
  event_date: string
  venue: string
  logo_url: string | null
  pass_prefix: string
  updated_at: string
}

export interface School {
  id: string
  school_code: string
  school_name: string
  address: string
  city: string
  district: string
  state: string
  pin_code: string
  teacher_name: string
  teacher_contact: string
  teacher_email: string | null
  coordinator_id: string | null
  submitted_by_name?: string | null
  submitted_by_phone?: string | null
  distribution_status: DistributionStatus
  created_at: string
  updated_at: string
  // Joined fields
  coordinator?: { full_name: string; email: string } | null
  teams?: Team[]
  sync_status?: SyncStatus
}

export interface Team {
  id: string
  team_code: string
  school_id: string
  group_name: string
  project_title: string
  coordinator_id: string | null
  payment_status?: PaymentStatus
  fee_amount?: number
  created_at: string
  updated_at: string
  // Joined fields
  school?: School | null
  students?: Student[]
  sync_status?: SyncStatus
}

export interface Student {
  id: string
  registration_number: string
  team_id: string
  student_name: string
  age: number
  standard: string
  created_at: string
  // Joined fields
  team?: Team | null
  pass?: Pass | null
  sync_status?: SyncStatus
}

export interface Pass {
  id: string
  student_id: string
  pass_token: string
  pdf_path: string | null
  status: PassStatus
  verified_at: string | null
  verified_by: string | null
  issued_at: string
}

export interface AuditLog {
  id: string
  user_id: string | null
  action: string
  entity_type: string
  entity_id: string | null
  details: Record<string, unknown> | null
  created_at: string
  user?: { full_name: string; email: string } | null
}

export interface OfflineSchoolPayload {
  id: string
  school_name: string
  address: string
  city: string
  district: string
  state: string
  pin_code: string
  teacher_name: string
  teacher_contact: string
  teacher_email?: string | null
  submitted_by_name?: string | null
  submitted_by_phone?: string | null
}

export interface OfflineTeamStudentInput {
  id: string
  student_name: string
  age: number
  standard: string
}

export interface OfflineTeamPayload {
  id: string
  school_id: string
  group_name: string
  project_title: string
  payment_status: PaymentStatus
  students: OfflineTeamStudentInput[]
}

export interface OfflineQueueItem {
  id: string
  type: 'school' | 'team'
  payload: OfflineSchoolPayload | OfflineTeamPayload
  status: SyncStatus
  error?: string
  attempts: number
  created_at: string
  updated_at: string
}
