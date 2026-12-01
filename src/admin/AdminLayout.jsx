import { Suspense, useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import {
  ArrowLeft,
  BookOpen,
  CircleDashed,
  Flag,
  LayoutDashboard,
  Megaphone,
  Menu,
  MessageSquareHeart,
  MessagesSquare,
  ScrollText,
  Settings2,
  Shapes,
  Users,
  X,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAuth } from '@/features/auth/AuthProvider'
import { useMyProfile } from '@/lib/queries/profile'
import { useAdminBadges } from '@/lib/queries/admin'
import { LogoMark } from '@/components/brand/Logo'
import { ThemeToggle } from '@/components/theme-toggle'
import { UserAvatar } from '@/components/social/UserAvatar'
import { PeriodProvider } from '@/admin/period'
import { DateRangePicker } from '@/admin/components/DateRangePicker'
import {
  RoleTag,
  RowsSkeleton,
} from '@/admin/components/ui'

const NAV = [
  { to: '/admin', label: 'Aperçu', icon: LayoutDashboard, end: true },
  { to: '/admin/users', label: 'Membres', icon: Users },
  { to: '/admin/collections', label: 'Cours', icon: BookOpen },
  { to: '/admin/posts', label: 'Publications', icon: MessagesSquare },
  { to: '/admin/statuses', label: 'Statuts', icon: CircleDashed },
  { to: '/admin/reports', label: 'Signalements', icon: Flag, badge: 'reports' },
  { to: '/admin/feedback', label: 'Avis', icon: MessageSquareHeart, badge: 'feedback' },
  { to: '/admin/subjects', label: 'Matières', icon: Shapes },
  { to: '/admin/announcements', label: 'Annonces', icon: Megaphone },
  { to: '/admin/audit', label: 'Journal', icon: ScrollText },
  { to: '/admin/settings', label: 'Paramètres', icon: Settings2 },
]

function titleFor(pathname) {
  const hit = [...NAV].reverse().find((n) =>
    n.end ? pathname === n.to : pathname.startsWith(n.to),
  )
  return hit?.label ?? 'Administration'
}

export default function AdminLayout() {
  const { pathname } = useLocation()
  // Le tiroir est « ouvert pour ce chemin » : naviguer le referme sans effet.
  const [drawerPath, setDrawerPath] = useState(null)
  const drawer = drawerPath === pathname
  const setDrawer = (open) => setDrawerPath(open ? pathname : null)
  useEffect(() => {
    if (!drawer) return
    const onKey = (e) => e.key === 'Escape' && setDrawerPath(null)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [drawer])

  const showPeriod = pathname === '/admin'

  return (
    <PeriodProvider>
      <div className="min-h-dvh lg:grid lg:grid-cols-[240px_1fr]">
        {/* Sidebar desktop */}
        <aside className="sticky top-0 hidden h-dvh border-r border-border bg-background-deep lg:block">
          <SidebarContent />
        </aside>

        {/* Tiroir mobile */}
        {drawer && (
          <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation admin">
            <button
              type="button"
              aria-label="Fermer le menu"
              className="absolute inset-0 bg-black/50"
              onClick={() => setDrawer(false)}
            />
            <aside className="absolute inset-y-0 left-0 w-[264px] border-r border-border bg-background-deep shadow-2xl">
              <button
                type="button"
                onClick={() => setDrawer(false)}
                aria-label="Fermer le menu"
                className="absolute top-4 right-3 inline-flex size-9 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground"
              >
                <X className="size-5" />
              </button>
              <SidebarContent />
            </aside>
          </div>
        )}

        <div className="flex min-w-0 flex-col">
          <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-background/85 px-4 backdrop-blur-md sm:px-6">
            <button
              type="button"
              onClick={() => setDrawer(true)}
              aria-label="Ouvrir le menu"
              className="inline-flex size-10 items-center justify-center rounded-xl border border-border lg:hidden"
            >
              <Menu className="size-5" />
            </button>
            <p className="min-w-0 flex-1 truncate font-display text-lg font-semibold tracking-tight lg:text-xl">
              {titleFor(pathname)}
            </p>
            {showPeriod && <DateRangePicker />}
            <ThemeToggle className="size-10 rounded-xl border border-border" />
          </header>

          <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 py-6 sm:px-6 lg:py-8">
            <Suspense fallback={<RowsSkeleton rows={8} />}>
              <Outlet />
            </Suspense>
          </main>
        </div>
      </div>
    </PeriodProvider>
  )
}

function SidebarContent() {
  const { user } = useAuth()
  const { data: profile } = useMyProfile()
  const { data: badges } = useAdminBadges()

  return (
    <div className="flex h-full flex-col gap-5 px-3 py-5">
      <Link to="/admin" className="flex items-center gap-2.5 px-2">
        <LogoMark className="size-7" />
        <span className="font-display text-[18px] font-semibold tracking-tight">Cirasphère</span>
        <span className="rounded-md border border-primary-line px-1.5 py-0.5 text-[11px] font-semibold text-primary">
          Admin
        </span>
      </Link>

      <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto" aria-label="Administration">
        {NAV.map(({ to, label, icon: Icon, end, badge }) => {
          const count = badge ? badges?.[badge] ?? 0 : 0
          return (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'group flex h-10 items-center gap-3 rounded-xl px-3 text-[14px] font-medium transition-colors',
                  isActive
                    ? 'bg-accent text-foreground'
                    : 'text-muted-foreground hover:bg-card-2 hover:text-foreground',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <Icon className={cn('size-[18px] shrink-0', isActive && 'text-primary')} />
                  <span className="flex-1">{label}</span>
                  {count > 0 && (
                    <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-ember px-1.5 text-[11px] font-bold text-ember-foreground tabular-nums">
                      {count > 99 ? '99+' : count}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          )
        })}
      </nav>

      <Link
        to="/app"
        className="group flex items-center gap-3 rounded-[14px] border border-border bg-card p-2.5 transition-colors hover:bg-card-2"
      >
        <UserAvatar profile={profile} className="size-9" />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 truncate text-sm font-semibold">
            <span className="truncate">{profile?.full_name || profile?.username}</span>
          </p>
          <p className="truncate text-xs text-muted-foreground-2">{user?.email}</p>
          <div className="mt-1">
            <RoleTag role={profile?.role} />
          </div>
        </div>
        <ArrowLeft
          className="size-4 shrink-0 text-muted-foreground-2 transition-transform group-hover:-translate-x-0.5"
          aria-label="Retour à l’app"
        />
      </Link>
    </div>
  )
}
