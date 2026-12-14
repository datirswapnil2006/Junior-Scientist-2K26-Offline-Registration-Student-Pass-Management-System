import { z } from 'zod'

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
})

export const schoolSchema = z.object({
  school_name: z.string().trim().min(3, 'School name is required (min 3 characters)').max(180),
  address: z.string().trim().min(5, 'Complete address is required').max(300),
  city: z.string().trim().min(2, 'City is required').max(100),
  district: z.string().trim().min(2, 'District is required').max(100),
  state: z.string().trim().min(2, 'State is required').max(100),
  pin_code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter a valid 6-digit PIN code'),
  teacher_name: z.string().trim().min(2, 'Teacher representative name is required').max(120),
  teacher_contact: z
    .string()
    .trim()
    .regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'),
  teacher_email: z
    .string()
    .trim()
    .email('Enter a valid email address')
    .optional()
    .or(z.literal('')),
})

export const studentMemberSchema = z.object({
  student_name: z.string().trim().min(2, 'Student full name is required').max(120),
  age: z.coerce
    .number({ error: 'Age must be a number' })
    .int('Age must be a whole number')
    .min(5, 'Minimum age is 5')
    .max(25, 'Maximum age is 25'),
  standard: z.string().trim().min(1, 'Standard / Class is required').max(30),
})

export const teamRegistrationSchema = z.object({
  school_id: z.string().uuid('Please select a registered school'),
  group_name: z.string().trim().min(2, 'Group / Team name is required').max(120),
  project_title: z.string().trim().min(3, 'Project title is required').max(200),
  payment_status: z.enum(['paid', 'unpaid']).default('unpaid'),
  students: z
    .array(studentMemberSchema)
    .min(1, 'At least 1 student is required per team')
    .max(3, 'A team can have a maximum of 3 students')
    .refine(
      (arr) => {
        const names = arr.map((s) => s.student_name.trim().toLowerCase())
        return new Set(names).size === arr.length
      },
      { message: 'Students in the same team must have distinct names' }
    ),
})

export const eventSettingsSchema = z.object({
  event_title: z.string().trim().min(3, 'Event title is required').max(120),
  event_subtitle: z.string().trim().min(3, 'Event subtitle is required').max(160),
  system_subtitle: z.string().trim().min(3, 'System subtitle is required').max(160),
  organizer_name: z.string().trim().min(5, 'Organizer name is required').max(220),
  event_date: z.string().trim().min(4, 'Event date is required'),
  venue: z.string().trim().min(3, 'Venue is required').max(200),
  pass_prefix: z
    .string()
    .trim()
    .regex(/^[A-Z0-9]{2,8}$/, 'Pass prefix must be 2-8 uppercase alphanumeric characters'),
  logo_url: z.string().trim().url('Enter a valid URL').optional().or(z.literal('')),
})

export const coordinatorCreateSchema = z.object({
  full_name: z.string().trim().min(2, 'Full name is required').max(120),
  email: z.string().trim().email('Valid email is required'),
  phone: z
    .string()
    .trim()
    .regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit mobile number')
    .optional()
    .or(z.literal('')),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  role: z.enum(['coordinator', 'admin']),
})

export type LoginFormValues = z.infer<typeof loginSchema>
export type SchoolFormValues = z.infer<typeof schoolSchema>
export type TeamRegistrationFormValues = z.infer<typeof teamRegistrationSchema>
export type EventSettingsFormValues = z.infer<typeof eventSettingsSchema>
export type CoordinatorCreateFormValues = z.infer<typeof coordinatorCreateSchema>
