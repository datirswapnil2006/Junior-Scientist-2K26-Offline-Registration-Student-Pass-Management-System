import { jsPDF } from 'jspdf'
import QRCode from 'qrcode'
import { buildVerificationUrl, formatDate } from '@/lib/utils'
import type { EventSettings, Student } from '@/types/database'

async function generateQrDataUrl(passToken: string): Promise<string> {
  const url = buildVerificationUrl(passToken)
  return QRCode.toDataURL(url, {
    width: 260,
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

/** Truncates text with an ellipsis so it never wraps into adjacent pass fields. */
function fitSingleLine(doc: jsPDF, text: string, maxWidth: number): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (!clean) return '—'
  if (doc.getTextWidth(clean) <= maxWidth) return clean

  let trimmed = clean
  while (trimmed.length > 1 && doc.getTextWidth(`${trimmed}...`) > maxWidth) {
    trimmed = trimmed.slice(0, -1)
  }
  return `${trimmed.trimEnd()}...`
}

/** Splits text into at most `maxLines` lines, truncating the last line if needed. */
function fitMultiLine(doc: jsPDF, text: string, maxWidth: number, maxLines: number): string[] {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (!clean) return ['—']
  const lines = doc.splitTextToSize(clean, maxWidth) as string[]
  if (lines.length <= maxLines) return lines
  const kept = lines.slice(0, maxLines)
  kept[maxLines - 1] = fitSingleLine(doc, kept[maxLines - 1], maxWidth)
  return kept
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

  // Outer card
  doc.setFillColor(255, 255, 255)
  doc.setDrawColor(203, 213, 225)
  doc.setLineWidth(0.5)
  doc.roundedRect(x, y, width, height, 3, 3, 'FD')

  // Navy header band
  const headerH = 22
  doc.setFillColor(15, 41, 66)
  doc.roundedRect(x, y, width, headerH, 3, 3, 'F')
  doc.rect(x, y + headerH - 4, width, 4, 'F')

  // Accent stripe
  doc.setFillColor(37, 99, 235)
  doc.rect(x, y + headerH, width, 1.2, 'F')

  // College / Event Logo
  let textOffsetX = x + 6
  if (logoDataUrl) {
    doc.setFillColor(255, 255, 255)
    doc.roundedRect(x + 5, y + 3.5, 15, 15, 1.8, 1.8, 'F')
    doc.addImage(logoDataUrl, 'JPEG', x + 5.7, y + 4.2, 13.6, 13.6)
    textOffsetX = x + 23
  }

  // Right-side Entry Pass Badge
  const badgeW = 33
  const badgeX = x + width - badgeW - 5
  doc.setFillColor(29, 78, 216)
  doc.roundedRect(badgeX, y + 6, badgeW, 10, 2, 2, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(7.5)
  doc.text('STUDENT PASS', badgeX + badgeW / 2, y + 12.2, { align: 'center' })

  // Header Title & Organizer (strictly bounded between logo & badge)
  const headerTextW = badgeX - textOffsetX - 4
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11.5)
  doc.text(fitSingleLine(doc, settings.event_title.toUpperCase(), headerTextW), textOffsetX, y + 8.5)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7)
  doc.setTextColor(191, 219, 254)
  const orgLines = fitMultiLine(doc, settings.organizer_name, headerTextW, 2)
  doc.text(orgLines, textOffsetX, y + 13.2, { lineHeightFactor: 1.25 })

  // Body layout
  const qrSize = 33
  const qrBoxW = qrSize + 5
  const qrX = x + width - qrBoxW - 5
  const leftW = qrX - (x + 6) - 6
  const bodyY = y + headerH + 6.5

  // Student Full Name
  doc.setTextColor(100, 116, 139)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(6.5)
  doc.text('STUDENT FULL NAME', x + 6, bodyY)

  doc.setTextColor(15, 23, 42)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11.5)
  doc.text(fitSingleLine(doc, student.student_name, leftW), x + 6, bodyY + 5)

  // Registration ID, Status & Std/Age Pills
  const pillY = bodyY + 7.8
  doc.setFillColor(239, 246, 255)
  doc.setDrawColor(191, 219, 254)
  doc.roundedRect(x + 6, pillY, 42, 6.8, 1.5, 1.5, 'FD')
  doc.setTextColor(15, 41, 66)
  doc.setFont('courier', 'bold')
  doc.setFontSize(8.5)
  doc.text(student.registration_number, x + 27, pillY + 4.7, { align: 'center' })

  if (status === 'VERIFIED') {
    doc.setFillColor(220, 252, 231)
    doc.setTextColor(21, 128, 61)
  } else {
    doc.setFillColor(224, 242, 254)
    doc.setTextColor(3, 105, 161)
  }
  doc.roundedRect(x + 50.5, pillY, 22, 6.8, 1.5, 1.5, 'F')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(7)
  doc.text(status, x + 61.5, pillY + 4.6, { align: 'center' })

  doc.setTextColor(71, 85, 105)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7.5)
  doc.text(`Std: ${student.standard}  |  Age: ${student.age}`, x + 76, pillY + 4.6)

  // Details Grid (single-line truncated fields so nothing ever overlaps)
  const drawField = (label: string, val: string, fx: number, fy: number, maxW: number) => {
    doc.setTextColor(100, 116, 139)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(6.2)
    doc.text(label, fx, fy)

    doc.setTextColor(30, 41, 59)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.5)
    doc.text(fitSingleLine(doc, val, maxW), fx, fy + 4)
  }

  const row1Y = pillY + 12.5
  const row2Y = row1Y + 10.5
  const row3Y = row2Y + 10.5
  const colSplitW = (leftW - 4) / 2

  drawField('SCHOOL NAME', schoolName, x + 6, row1Y, leftW)
  drawField('TEAM NAME & ID', `${teamName} (${teamCode})`, x + 6, row2Y, colSplitW + 10)
  drawField('TEACHER REPRESENTATIVE', teacherName, x + 6 + colSplitW + 14, row2Y, colSplitW - 14)
  drawField('PROJECT TITLE', projectTitle, x + 6, row3Y, leftW)

  // Right Column QR Code Box
  const qrBoxY = bodyY
  doc.setDrawColor(226, 232, 240)
  doc.setFillColor(248, 250, 252)
  doc.roundedRect(qrX, qrBoxY, qrBoxW, qrSize + 11, 2, 2, 'FD')

  if (qrDataUrl) {
    doc.addImage(qrDataUrl, 'PNG', qrX + 2.5, qrBoxY + 2.5, qrSize, qrSize)
  }
  doc.setTextColor(71, 85, 105)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(6.5)
  doc.text('SCAN TO VERIFY', qrX + qrBoxW / 2, qrBoxY + qrSize + 7.5, { align: 'center' })

  // Footer strip
  const footerLineY = y + height - 8.5
  doc.setDrawColor(226, 232, 240)
  doc.line(x + 6, footerLineY, x + width - 6, footerLineY)
  doc.setTextColor(100, 116, 139)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7)
  const footerText = `Event Date: ${formatDate(settings.event_date)}  |  Venue: ${settings.venue}`
  doc.text(fitSingleLine(doc, footerText, width - 12), x + 6, footerLineY + 4.5)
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
  const cardH = 86
  const startY = 11
  const gapY = 7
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
