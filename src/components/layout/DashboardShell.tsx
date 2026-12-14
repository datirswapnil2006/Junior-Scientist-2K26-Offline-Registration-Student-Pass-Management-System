import { useState } from 'react'
import {
  Building2,
  ClipboardList,
  FileSpreadsheet,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  RefreshCw,
  Settings,
  Shield,
  Ticket,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react'
import { useApp } from '@/contexts/AppContext'
import { useSync } from '@/contexts/SyncContext'
import { cn, formatDate } from '@/lib/utils'
import type { NavTab } from '@/types/database'
import { Badge, Button } from '@/components/ui/primitives'

interface DashboardShellProps {
  activeTab: NavTab
  onSelectTab: (tab: NavTab) => void
  children: React.ReactNode
}

export function DashboardShell({ activeTab, onSelectTab, children }: DashboardShellProps) {
  const { settings, profile, isAdmin, signOut } = useApp()
  const { isOnline, pendingCount, syncState, syncNow } = useSync()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  const navItems: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }>; adminOnly?: boolean }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'school-registration', label: 'School Registration', icon: Building2 },
    { id: 'school-management', label: 'School Management', icon: ClipboardList },
    { id: 'team-registration', label: 'Team Registration', icon: Users },
    { id: 'student-management', label: 'Student Management', icon: GraduationCap },
    { id: 'student-passes', label: 'Student Passes', icon: Ticket },
    { id: 'excel-export', label: 'Excel Export', icon: FileSpreadsheet, adminOnly: true },
    { id: 'coordinator-management', label: 'Coordinator Management', icon: Shield, adminOnly: true },
    { id: 'settings', label: 'Settings', icon: Settings },
  ]

  const visibleNav = navItems.filter((item) => !item.adminOnly || isAdmin)

  const handleNavClick = (tab: NavTab) => {
    onSelectTab(tab)
    setMobileMenuOpen(false)
  }

  const SidebarContent = (
    <div className="flex h-full flex-col bg-navy-900 text-white">
      {/* Sidebar Brand */}
      <div className="flex items-center gap-3 border-b border-white/10 px-5 py-5">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white p-1">
          <img
            src={settings.logo_url || '/college-logo.jpg'}
            alt={settings.event_title}
            className="h-full w-full rounded-lg object-contain"
          />
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-extrabold tracking-tight">{settings.event_title}</p>
          <p className="truncate text-[11px] text-blue-200/80">Event Control Panel</p>
        </div>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {visibleNav.map((item) => {
          const Icon = item.icon
          const active = activeTab === item.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              className={cn(
                'flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer',
                active
                  ? 'bg-white text-navy-900 shadow-sm'
                  : 'text-blue-100/85 hover:bg-white/10 hover:text-white'
              )}
            >
              <Icon className={cn('h-4 w-4 shrink-0', active ? 'text-navy-900' : 'text-blue-300')} />
              <span className="truncate">{item.label}</span>
            </button>
          )
        })}
      </nav>

      {/* User Footer & Logout */}
      <div className="border-t border-white/10 p-4 space-y-3">
        <div className="rounded-xl bg-white/5 px-3 py-2.5">
          <p className="truncate text-xs font-semibold text-white">
            {profile?.full_name ?? 'User'}
          </p>
          <p className="truncate text-[11px] text-blue-200/80">{profile?.email}</p>
          <span className="mt-1.5 inline-block rounded bg-blue-500/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-blue-200">
            {profile?.role ?? 'coordinator'}
          </span>
        </div>

        <button
          type="button"
          onClick={signOut}
          className="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2 text-sm font-medium text-rose-200 hover:bg-rose-500/15 hover:text-white transition-colors cursor-pointer"
        >
          <LogOut className="h-4 w-4" />
          <span>Logout</span>
        </button>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 w-72 max-w-[85vw]">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="absolute right-3 top-4 rounded-lg p-1.5 text-white/70 hover:bg-white/10"
              aria-label="Close navigation"
            >
              <X className="h-5 w-5" />
            </button>
            {SidebarContent}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col lg:pl-64 min-w-0">
        {/* Top Header */}
        <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/95 backdrop-blur-sm">
          <div className="flex flex-col gap-2 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="mt-0.5 rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
                aria-label="Open navigation"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-base font-extrabold tracking-tight text-navy-900 sm:text-lg">
                    {settings.event_title}
                  </h1>
                  <span className="hidden sm:inline text-slate-300">|</span>
                  <span className="text-xs font-medium text-navy-700">
                    {settings.system_subtitle}
                  </span>
                </div>
                <p className="truncate text-xs text-slate-500">
                  {settings.organizer_name} · Event Date: {formatDate(settings.event_date)}
                </p>
              </div>
            </div>

            {/* Live Network & Sync Indicators */}
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={isOnline ? 'success' : 'warning'}>
                {isOnline ? (
                  <span className="flex items-center gap-1">
                    <Wifi className="h-3 w-3" /> Online
                  </span>
                ) : (
                  <span className="flex items-center gap-1">
                    <WifiOff className="h-3 w-3" /> Offline
                  </span>
                )}
              </Badge>

              {pendingCount > 0 ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={syncNow}
                  disabled={!isOnline || syncState === 'syncing'}
                  className="h-7 border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 text-xs"
                >
                  <RefreshCw className={cn('h-3.5 w-3.5', syncState === 'syncing' && 'animate-spin')} />
                  {syncState === 'syncing' ? 'Syncing...' : `${pendingCount} Pending Sync`}
                </Button>
              ) : (
                <Badge variant="neutral" className="text-[11px]">
                  All Synced
                </Badge>
              )}
            </div>
          </div>
        </header>

        {/* Active View */}
        <main className="flex-1 px-3 py-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  )
}
