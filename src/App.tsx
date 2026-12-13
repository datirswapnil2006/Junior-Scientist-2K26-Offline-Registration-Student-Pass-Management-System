import { useEffect, useState } from 'react'
import { AppProvider, useApp } from '@/contexts/AppContext'
import { SyncProvider } from '@/contexts/SyncContext'
import { ToastProvider } from '@/components/ui/toast'
import { LoginScreen } from '@/components/auth/LoginScreen'
import { PublicRegistrationPortal } from '@/components/public/PublicRegistrationPortal'
import { DashboardShell } from '@/components/layout/DashboardShell'
import { DashboardView } from '@/components/dashboard/DashboardView'
import { SchoolRegistrationForm } from '@/components/schools/SchoolRegistrationForm'
import { SchoolManagementView } from '@/components/schools/SchoolManagementView'
import { TeamRegistrationForm } from '@/components/teams/TeamRegistrationForm'
import { StudentManagementView } from '@/components/students/StudentManagementView'
import { StudentPassesView } from '@/components/passes/StudentPassesView'
import { PassVerificationPage } from '@/components/passes/PassVerificationPage'
import { ExcelExportView } from '@/components/export/ExcelExportView'
import { CoordinatorManagementView } from '@/components/admin/CoordinatorManagementView'
import { SettingsView } from '@/components/settings/SettingsView'
import { useRegistrationData } from '@/hooks/useRegistrationData'
import type { NavTab } from '@/types/database'

function MainRouter() {
  const { user, loading, isAdmin } = useApp()
  const [verifyToken, setVerifyToken] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search)
    return params.get('verify')
  })
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard')
  const [showLogin, setShowLogin] = useState(false)
  const [selectedSchoolForTeam, setSelectedSchoolForTeam] = useState<string | null>(null)
  const [selectedSchoolForStudents, setSelectedSchoolForStudents] = useState<string | null>(null)

  const dataset = useRegistrationData()

  useEffect(() => {
    const onPopState = () => {
      const params = new URLSearchParams(window.location.search)
      setVerifyToken(params.get('verify'))
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  // Public-safe QR verification route
  if (verifyToken) {
    return (
      <PassVerificationPage
        token={verifyToken}
        onBackToApp={() => {
          const url = new URL(window.location.href)
          url.searchParams.delete('verify')
          window.history.replaceState({}, '', url.toString())
          setVerifyToken(null)
        }}
      />
    )
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-center space-y-2">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-navy-900 border-t-transparent" />
          <p className="text-sm font-medium text-slate-600">Loading Junior Scientist 2K26...</p>
        </div>
      </div>
    )
  }

  if (!user) {
    if (showLogin) {
      return <LoginScreen onBack={() => setShowLogin(false)} />
    }
    return <PublicRegistrationPortal onOpenLogin={() => setShowLogin(true)} />
  }

  return (
    <DashboardShell activeTab={activeTab} onSelectTab={setActiveTab}>
      {dataset.error && (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-medium text-rose-800">
          Data sync notice: {dataset.error}
        </div>
      )}

      {activeTab === 'dashboard' && (
        <DashboardView
          schools={dataset.schools}
          teams={dataset.teams}
          students={dataset.students}
          coordinators={dataset.coordinators}
          auditLogs={dataset.auditLogs}
          loading={dataset.loading}
          onNavigate={setActiveTab}
        />
      )}

      {activeTab === 'school-registration' && (
        <SchoolRegistrationForm
          existingSchools={dataset.schools}
          onSuccess={dataset.reload}
          onProceedToTeam={(schoolId) => {
            setSelectedSchoolForTeam(schoolId)
            setActiveTab('team-registration')
          }}
          onNavigate={setActiveTab}
        />
      )}

      {activeTab === 'school-management' && (
        <SchoolManagementView
          schools={dataset.schools}
          teams={dataset.teams}
          students={dataset.students}
          onReload={dataset.reload}
          onAddTeam={(schoolId) => {
            setSelectedSchoolForTeam(schoolId)
            setActiveTab('team-registration')
          }}
          onViewStudents={(schoolId) => {
            setSelectedSchoolForStudents(schoolId)
            setActiveTab('student-management')
          }}
        />
      )}

      {activeTab === 'team-registration' && (
        <TeamRegistrationForm
          schools={dataset.schools}
          teams={dataset.teams}
          initialSchoolId={selectedSchoolForTeam}
          onSuccess={dataset.reload}
          onNavigate={setActiveTab}
        />
      )}

      {activeTab === 'student-management' && (
        <StudentManagementView
          schools={dataset.schools}
          teams={dataset.teams}
          students={dataset.students}
          coordinators={dataset.coordinators}
          initialSchoolFilter={selectedSchoolForStudents}
        />
      )}

      {activeTab === 'student-passes' && (
        <StudentPassesView
          schools={dataset.schools}
          teams={dataset.teams}
          students={dataset.students}
        />
      )}

      {activeTab === 'excel-export' && isAdmin && (
        <ExcelExportView
          schools={dataset.schools}
          teams={dataset.teams}
          students={dataset.students}
          coordinators={dataset.coordinators}
        />
      )}

      {activeTab === 'coordinator-management' && isAdmin && (
        <CoordinatorManagementView
          coordinators={dataset.coordinators}
          onReload={dataset.reload}
        />
      )}

      {activeTab === 'settings' && <SettingsView />}
    </DashboardShell>
  )
}

export default function App() {
  return (
    <ToastProvider>
      <AppProvider>
        <SyncProvider>
          <MainRouter />
        </SyncProvider>
      </AppProvider>
    </ToastProvider>
  )
}
