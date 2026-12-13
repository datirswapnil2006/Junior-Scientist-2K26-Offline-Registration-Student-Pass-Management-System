import { useMemo, useState } from 'react'
import { FileSpreadsheet, Download, Filter } from 'lucide-react'
import { exportRegistrationWorkbook } from '@/lib/excelExport'
import { useToast } from '@/components/ui/toast'
import type { Profile, School, Student, Team } from '@/types/database'
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Select,
} from '@/components/ui/primitives'

interface ExcelExportViewProps {
  schools: School[]
  teams: Team[]
  students: Student[]
  coordinators: Profile[]
}

export function ExcelExportView({
  schools,
  teams,
  students,
  coordinators,
}: ExcelExportViewProps) {
  const { toast } = useToast()

  const [schoolId, setSchoolId] = useState('')
  const [coordinatorId, setCoordinatorId] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [exporting, setExporting] = useState(false)

  const filteredData = useMemo(() => {
    const fSchools = schools.filter((s) => {
      if (schoolId && s.id !== schoolId) return false
      if (coordinatorId && s.coordinator_id !== coordinatorId) return false
      const created = s.created_at.slice(0, 10)
      if (dateFrom && created < dateFrom) return false
      if (dateTo && created > dateTo) return false
      return true
    })

    const schoolIds = new Set(fSchools.map((s) => s.id))
    const fTeams = teams.filter((t) => schoolIds.has(t.school_id))
    const teamIds = new Set(fTeams.map((t) => t.id))
    const fStudents = students.filter((st) => teamIds.has(st.team_id))

    return { schools: fSchools, teams: fTeams, students: fStudents }
  }, [schools, teams, students, schoolId, coordinatorId, dateFrom, dateTo])

  const handleExport = async () => {
    if (filteredData.schools.length === 0) {
      toast({
        type: 'error',
        title: 'No Data to Export',
        description: 'Adjust your filters to include at least one school.',
      })
      return
    }
    setExporting(true)
    try {
      await exportRegistrationWorkbook({
        schools: filteredData.schools,
        teams: filteredData.teams,
        students: filteredData.students,
        filename: 'Junior_Scientist_2K26_Final_Registration.xlsx',
      })
      toast({
        type: 'success',
        title: 'Excel Workbook Downloaded',
        description: 'Generated 4 formatted worksheets (Schools, Teams, Students, Passes).',
      })
    } catch (err) {
      toast({
        type: 'error',
        title: 'Export Failed',
        description: err instanceof Error ? err.message : 'Unable to generate Excel file',
      })
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Card>
        <CardHeader className="border-b border-slate-100">
          <CardTitle className="flex items-center gap-2 text-lg">
            <FileSpreadsheet className="h-5 w-5 text-emerald-700" />
            Admin Excel Report Export
          </CardTitle>
          <CardDescription>
            Generates <code className="font-mono text-xs">Junior_Scientist_2K26_Final_Registration.xlsx</code> with 4 formatted worksheets: School Details, Team Details, Student Details, and Pass Details.
          </CardDescription>
        </CardHeader>

        <CardContent className="p-6 space-y-6">
          <div className="space-y-3">
            <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-600">
              <Filter className="h-3.5 w-3.5" />
              Export Filters
            </h4>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>School Filter</Label>
                <Select value={schoolId} onChange={(e) => setSchoolId(e.target.value)}>
                  <option value="">All Schools</option>
                  {schools.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.school_name} ({s.school_code})
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Coordinator Filter</Label>
                <Select value={coordinatorId} onChange={(e) => setCoordinatorId(e.target.value)}>
                  <option value="">All Coordinators</option>
                  {coordinators.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.full_name} ({c.role})
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Registration Date From</Label>
                <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
              </div>

              <div className="space-y-1.5">
                <Label>Registration Date To</Label>
                <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4 rounded-xl bg-slate-50 p-4 text-center border border-slate-200/80">
            <div>
              <p className="text-2xl font-bold text-navy-900">{filteredData.schools.length}</p>
              <p className="text-xs text-slate-500">Schools</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-navy-900">{filteredData.teams.length}</p>
              <p className="text-xs text-slate-500">Teams</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-navy-900">{filteredData.students.length}</p>
              <p className="text-xs text-slate-500">Students & Passes</p>
            </div>
          </div>

          <div className="flex justify-end gap-3">
            <Button
              variant="outline"
              onClick={() => {
                setSchoolId('')
                setCoordinatorId('')
                setDateFrom('')
                setDateTo('')
              }}
            >
              Reset Filters
            </Button>
            <Button variant="success" size="lg" onClick={handleExport} disabled={exporting}>
              <Download className="h-4 w-4" />
              {exporting ? 'Generating Workbook...' : 'Download Excel Report (.xlsx)'}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
