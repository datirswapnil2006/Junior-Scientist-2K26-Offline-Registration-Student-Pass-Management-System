import { describe, expect, it } from 'vitest'
import { schoolSchema, teamRegistrationSchema } from '../validation'
import { buildVerificationUrl, buildWhatsAppShareUrl, generateUuid, sanitizeText } from '../utils'

describe('School & Team Validation Schemas', () => {
  it('validates a complete school registration payload', () => {
    const res = schoolSchema.safeParse({
      school_name: 'Vidarbha Public School',
      address: 'Camp Road, Near Bus Stand',
      city: 'Amravati',
      district: 'Amravati',
      state: 'Maharashtra',
      pin_code: '444601',
      teacher_name: 'Prof. S. Kulkarni',
      teacher_contact: '9876543210',
      teacher_email: 'teacher@school.edu.in',
    })
    expect(res.success).toBe(true)
  })

  it('rejects invalid PIN code and contact number', () => {
    const res = schoolSchema.safeParse({
      school_name: 'Test School',
      address: 'Main Road',
      city: 'Amravati',
      district: 'Amravati',
      state: 'Maharashtra',
      pin_code: '4446',
      teacher_name: 'Teacher',
      teacher_contact: '12345',
    })
    expect(res.success).toBe(false)
  })

  it('enforces exactly 3 distinct students in a team', () => {
    const validTeam = teamRegistrationSchema.safeParse({
      school_id: '550e8400-e29b-41d4-a716-446655440000',
      group_name: 'Solar Pioneers',
      project_title: 'Smart Solar Tracker',
      students: [
        { student_name: 'Aarav Sharma', age: 14, standard: '9th' },
        { student_name: 'Diya Deshmukh', age: 15, standard: '10th' },
        { student_name: 'Kabir Joshi', age: 14, standard: '9th' },
      ],
    })
    expect(validTeam.success).toBe(true)

    const duplicateStudents = teamRegistrationSchema.safeParse({
      school_id: '550e8400-e29b-41d4-a716-446655440000',
      group_name: 'Solar Pioneers',
      project_title: 'Smart Solar Tracker',
      students: [
        { student_name: 'Aarav Sharma', age: 14, standard: '9th' },
        { student_name: 'Aarav Sharma', age: 15, standard: '10th' },
        { student_name: 'Kabir Joshi', age: 14, standard: '9th' },
      ],
    })
    expect(duplicateStudents.success).toBe(false)
  })
})

describe('Utility Functions', () => {
  it('generates valid v4 UUIDs', () => {
    const id = generateUuid()
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i)
  })

  it('sanitizes angle brackets and whitespace', () => {
    expect(sanitizeText('  <script>alert(1)</script>  ')).toBe('scriptalert(1)/script')
  })

  it('builds WhatsApp share URL with 91 prefix for 10-digit Indian numbers', () => {
    const url = buildWhatsAppShareUrl('9876543210', 'Hello Teacher')
    expect(url).toContain('https://wa.me/919876543210?text=Hello%20Teacher')
  })

  it('builds opaque verification URL without student PII', () => {
    const url = buildVerificationUrl('abc123token')
    expect(url).toContain('?verify=abc123token')
  })
})
