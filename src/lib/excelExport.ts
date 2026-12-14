import ExcelJS from 'exceljs'
import type { School, Student, Team } from '@/types/database'

interface ExportData {
  schools: School[]
  teams: Team[]
  students: Student[]
  filename?: string
}

function styleWorksheet(ws: ExcelJS.Worksheet, columns: { header: string; key: string; width?: number }[]) {
  ws.columns = columns.map((c) => ({ header: c.header, key: c.key, width: c.width ?? 22 }))

  // Freeze header row
  ws.views = [{ state: 'frozen', ySplit: 1 }]

  // Auto-filter on header row
  ws.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: columns.length },
  }

  const headerRow = ws.getRow(1)
  headerRow.height = 26
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 }
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF0F2942' },
    }
    cell.alignment = { vertical: 'middle', horizontal: 'left' }
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    }
  })
}

function finalizeSheet(ws: ExcelJS.Worksheet) {
  ws.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return
    row.eachCell((cell) => {
      cell.alignment = { vertical: 'middle', wrapText: true }
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      }
      if (rowNumber % 2 === 0) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFF8FAFC' },
        }
      }
    })
  })

  // Auto-calculate column widths
  ws.columns.forEach((col) => {
    let maxLen = 12
    col.eachCell?.({ includeEmpty: true }, (cell) => {
      const val = cell.value ? String(cell.value) : ''
      if (val.length + 4 > maxLen) maxLen = Math.min(val.length + 4, 48)
    })
    col.width = maxLen
  })
}

export async function exportRegistrationWorkbook({
  schools,
  teams,
  students,
  filename = 'Junior_Scientist_2K26_Final_Registration.xlsx',
}: ExportData): Promise<void> {
  const wb = new ExcelJS.Workbook()
  wb.creator = 'Junior Scientist 2K26 System'
  wb.created = new Date()

  const schoolMap = new Map(schools.map((s) => [s.id, s]))

  // Sheet 1: School Details
  const wsSchools = wb.addWorksheet('School Details')
  styleWorksheet(wsSchools, [
    { header: 'School ID', key: 'school_code' },
    { header: 'School Name', key: 'school_name' },
    { header: 'Address', key: 'address' },
    { header: 'Teacher Name', key: 'teacher_name' },
    { header: 'Teacher Contact', key: 'teacher_contact' },
    { header: 'Coordinator', key: 'coordinator' },
    { header: 'Registration Date', key: 'created_at' },
  ])
  schools.forEach((s) => {
    const row = wsSchools.addRow({
      school_code: s.school_code,
      school_name: s.school_name,
      address: `${s.address}, ${s.city}, ${s.district}, ${s.state} - ${s.pin_code}`,
      teacher_name: s.teacher_name,
      teacher_contact: s.teacher_contact,
      coordinator: s.coordinator?.full_name ?? s.submitted_by_name ?? 'Field Submission',
      created_at: new Date(s.created_at),
    })
    row.getCell('created_at').numFmt = 'dd-mmm-yyyy hh:mm'
  })
  finalizeSheet(wsSchools)

  // Sheet 2: Team Details
  const wsTeams = wb.addWorksheet('Team Details')
  styleWorksheet(wsTeams, [
    { header: 'Team ID', key: 'team_code' },
    { header: 'School Name', key: 'school_name' },
    { header: 'Group Name', key: 'group_name' },
    { header: 'Project Title', key: 'project_title' },
    { header: 'Student Count', key: 'student_count' },
    { header: 'Fee Amount (INR)', key: 'fee_amount' },
    { header: 'Payment Status', key: 'payment_status' },
  ])
  teams.forEach((t) => {
    const count = students.filter((st) => st.team_id === t.id).length
    const schoolName = t.school?.school_name ?? schoolMap.get(t.school_id)?.school_name ?? '—'
    const feeAmount = t.fee_amount ?? count * 100
    wsTeams.addRow({
      team_code: t.team_code,
      school_name: schoolName,
      group_name: t.group_name,
      project_title: t.project_title,
      student_count: count,
      fee_amount: feeAmount,
      payment_status: (t.payment_status ?? 'unpaid').toUpperCase(),
    })
  })
  finalizeSheet(wsTeams)

  // Sheet 3: Student Details
  const wsStudents = wb.addWorksheet('Student Details')
  styleWorksheet(wsStudents, [
    { header: 'Registration Number', key: 'registration_number' },
    { header: 'Student Name', key: 'student_name' },
    { header: 'Age', key: 'age' },
    { header: 'Standard', key: 'standard' },
    { header: 'School Name', key: 'school_name' },
    { header: 'Team Name', key: 'team_name' },
    { header: 'Project Title', key: 'project_title' },
    { header: 'Team Payment', key: 'payment_status' },
    { header: 'Teacher Name', key: 'teacher_name' },
    { header: 'Teacher Contact', key: 'teacher_contact' },
    { header: 'Coordinator', key: 'coordinator' },
  ])
  students.forEach((st) => {
    const school = st.team?.school ?? (st.team?.school_id ? schoolMap.get(st.team.school_id) : undefined)
    wsStudents.addRow({
      registration_number: st.registration_number,
      student_name: st.student_name,
      age: st.age,
      standard: st.standard,
      school_name: school?.school_name ?? '—',
      team_name: st.team?.group_name ?? '—',
      project_title: st.team?.project_title ?? '—',
      payment_status: (st.team?.payment_status ?? 'unpaid').toUpperCase(),
      teacher_name: school?.teacher_name ?? '—',
      teacher_contact: school?.teacher_contact ?? '—',
      coordinator: school?.coordinator?.full_name ?? school?.submitted_by_name ?? 'Field Submission',
    })
  })
  finalizeSheet(wsStudents)

  // Sheet 4: Pass Details
  const wsPasses = wb.addWorksheet('Pass Details')
  styleWorksheet(wsPasses, [
    { header: 'Registration Number', key: 'registration_number' },
    { header: 'Student Name', key: 'student_name' },
    { header: 'School Name', key: 'school_name' },
    { header: 'Team ID', key: 'team_code' },
    { header: 'Pass Status', key: 'status' },
    { header: 'Pass Issue Date', key: 'issued_at' },
  ])
  students.forEach((st) => {
    const school = st.team?.school ?? (st.team?.school_id ? schoolMap.get(st.team.school_id) : undefined)
    const row = wsPasses.addRow({
      registration_number: st.registration_number,
      student_name: st.student_name,
      school_name: school?.school_name ?? '—',
      team_code: st.team?.team_code ?? '—',
      status: st.pass?.status ? st.pass.status.toUpperCase() : 'PENDING',
      issued_at: st.pass?.issued_at ? new Date(st.pass.issued_at) : null,
    })
    if (st.pass?.issued_at) {
      row.getCell('issued_at').numFmt = 'dd-mmm-yyyy hh:mm'
    }
  })
  finalizeSheet(wsPasses)

  const buffer = await wb.xlsx.writeBuffer()
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
