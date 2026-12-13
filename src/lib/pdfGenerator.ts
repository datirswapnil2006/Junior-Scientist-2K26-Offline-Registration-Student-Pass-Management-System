import { jsPDF } from 'jspdf'
import QRCode from 'qrcode'
import { buildVerificationUrl, formatDate } from '@/lib/utils'
import type { EventSettings, Student } from '@/types/database'

async function generateQrDataUrl(passToken: string): Promise<string> {
  const url = buildVerificationUrl(passToken)
  return QRCode.toDataURL(url, {
    width: 240,
    margin: 1,
    color: {
      dark: '#0f2942',
      light: '#ffffff',
    },
    errorCorrectionLevel: 'M',
  })
}

async function loadImageAsDataUrl(url: string): Promise<string | null> {
  try {
    const res = await fetch(url)
    if (!res.ok) return null
    const blob = await res.blob()
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onloadend = () => resolve(reader.result as string)
      reader.onerror = () => reject(new Error('Failed to read image'))
      reader.readAsDataURL(blob)
    })
  } catch {
    return null
  }
}

async function drawPassCard(
  doc: jsPDF,
  student: Student,
  settings: EventSettings,
  logoDataUrl: string | null,
  x: number,
  y: number,
  width: number,
  height: number
) {
  const passToken = student.pass?.pass_token ?? ''
  const qrDataUrl = passToken ? await generateQrDataUrl(passToken) : null

  const schoolName = student.team?.school?.school_name ?? 'Registered School'
  const teacherName = student.team?.school?.teacher_name ?? '—'
  const teamName = student.team?.group_name ?? '—'
  const teamCode = student.team?.team_code ?? '—'
  const projectTitle = student.team?.project_title ?? '—'
  const status = (student.pass?.status ?? 'issued').toUpperCase()

  // Card outer border & clean white background
  doc.setFillColor(255, 255, 255)
  doc.setDrawColor(203, 213, 225)
  doc.setLineWidth(0.5)
  doc.roundedRect(x, y, width, height, 3, 3, 'FD')

  // Navy header band
  const headerH = 20
  doc.setFillColor(15, 41, 66) // #0f2942
  doc.roundedRect(x, y, width, headerH, 3, 3, 'F')
  // Square off bottom corners of header
  doc.rect(x, y + headerH - 4, width, 4, 'F')

  // Accent stripe
  doc.setFillColor(37, 99, 235) // #2563eb
  doc.rect(x, y + headerH, width, 1.4, 'F')

  // Optional College / Event Logo in Header
  let textOffsetX = x + 6
  if (logoDataUrl) {
    doc.setFillColor(255, 255, 255)
    doc.roundedRect(x + 5, y + 3, 14, 14, 1.5, 1.5, 'F')
    doc.addImage(logoDataUrl, 'JPEG', x + 5.8, y + 3.8, 12.4, 12.4)
    textOffsetX = x + 22
  }

  // Header Text
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.text(settings.event_title.toUpperCase(), textOffsetX, y + 8)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7.5)
  doc.setTextColor(191, 219, 254)
  doc.text(settings.organizer_name, textOffsetX, y + 13.5, { maxWidth: width - 64 })

  // Right-side Entry Pass Badge
  doc.setFillColor(29, 78, 216)
  doc.roundedRect(x + width - 38, y + 4.5, 32, 11, 2, 2, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(7.5)
  doc.text('STUDENT PASS', x + width - 22, y + 11.2, { align: 'center' })

  // Body Left Column (Student & Project Details)
  const bodyY = y + headerH + 6
  const leftW = width - 48

  doc.setTextColor(100, 116, 139)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(7)
  doc.text('STUDENT FULL NAME', x + 6, bodyY)

  doc.setTextColor(15, 23, 42)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.text(student.student_name, x + 6, bodyY + 5.5, { maxWidth: leftW })

  // Registration ID pill
  doc.setFillColor(239, 246, 255)
  doc.setDrawColor(191, 219, 254)
  doc.roundedRect(x + 6, bodyY + 9, 44, 7.5, 1.5, 1.5, 'FD')
  doc.setTextColor(15, 41, 66)
  doc.setFont('courier', 'bold')
  doc.setFontSize(9)
  doc.text(student.registration_number, x + 8.5, bodyY + 14)

  // Status pill
  if (status === 'VERIFIED') {
    doc.setFillColor(220, 252, 231)
    doc.setTextColor(21, 128, 61)
  } else {
    doc.setFillColor(224, 242, 254)
    doc.setTextColor(3, 105, 161)
  }
  doc.roundedRect(x + 53, bodyY + 9, 24, 7.5, 1.5, 1.5, 'F')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(7.5)
  doc.text(status, x + 65, bodyY + 14, { align: 'center' })

  // Details Grid
  const gridY = bodyY + 22
  const drawField = (label: string, val: string, fx: number, fy: number, maxW: number) => {
    doc.setTextColor(100, 116, 139)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(6.5)
    doc.text(label, fx, fy)
    doc.setTextColor(30, 41, 59)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.5)
    doc.text(val, fx, fy + 4.2, { maxWidth: maxW })
  }

  drawField('SCHOOL', schoolName, x + 6, gridY, leftW)
  drawField('TEAM NAME & ID', `${teamName} (${teamCode})`, x + 6, gridY + 11, leftW / 2 + 12)
  drawField('TEACHER REP.', teacherName, x + 6 + leftW / 2 + 16, gridY + 11, leftW / 2 - 16)
  drawField('PROJECT TITLE', projectTitle, x + 6, gridY + 22, leftW)

  // Body Right Column (QR Code)
  const qrSize = 33
  const qrX = x + width - qrSize - 7
  const qrY = bodyY + 2

  doc.setDrawColor(226, 232, 240)
  doc.setFillColor(248, 250, 252)
  doc.roundedRect(qrX - 2, qrY - 2, qrSize + 4, qrSize + 11, 2, 2, 'FD')

  if (qrDataUrl) {
    doc.addImage(qrDataUrl, 'PNG', qrX, qrY, qrSize, qrSize)
  }
  doc.setTextColor(71, 85, 105)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(6.5)
  doc.text('SCAN TO VERIFY', qrX + qrSize / 2, qrY + qrSize + 4.5, { align: 'center' })

  // Footer strip
  const footerY = y + height - 8
  doc.setDrawColor(226, 232, 240)
  doc.line(x + 6, footerY - 2, x + width - 6, footerY - 2)
  doc.setTextColor(100, 116, 139)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7)
  doc.text(`Event Date: ${formatDate(settings.event_date)}  |  Venue: ${settings.venue}`, x + 6, footerY + 2.5, {
    maxWidth: width - 12,
  })
}

export async function generatePassesPdfBlob(
  students: Student[],
  settings: EventSettings
): Promise<Blob> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  })

  const pageW = 210
  const marginX = 14
  const cardW = pageW - marginX * 2
  const cardH = 84
  const startY = 14
  const gapY = 8
  const perPage = 3

  const logoDataUrl = await loadImageAsDataUrl(settings.logo_url || '/college-logo.jpg')

  for (let i = 0; i < students.length; i++) {
    if (i > 0 && i % perPage === 0) {
      doc.addPage()
    }
    const slot = i % perPage
    const y = startY + slot * (cardH + gapY)
    await drawPassCard(doc, students[i], settings, logoDataUrl, marginX, y, cardW, cardH)
  }

  return doc.output('blob')
}

export async function downloadPassesPdf(
  students: Student[],
  settings: EventSettings,
  filename: string
): Promise<void> {
  if (students.length === 0) return
  const blob = await generatePassesPdfBlob(students, settings)
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
