import { useState } from 'react'
import {
  Link,
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
} from 'react-router-dom'
import {
  Bell,
  Compass,
  House,
  Library,
  LogOut,
  MessageCircle,
  MessageSquareHeart,
  Plus,
  Search,
  ShieldCheck,
  Share2,
  Trash2,
  User as UserIcon,
  ChevronUp,
  ChevronRight,
} from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { friendlyError } from '@/lib/errors'
import { useAuth } from '@/features/auth/AuthProvider'
import { useMyProfile, useDeleteMyAccount } from '@/lib/queries/profile'
import { useConfirm } from '@/components/ConfirmProvider'
import { LogoMark } from '@/components/brand/Logo'
import { ThemeToggle } from '@/components/theme-toggle'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useChatRealtime, useTotalUnread } from '@/lib/queries/chat'
import {
  useNotificationsRealtime,
  useUnreadNotifCount,
} from '@/lib/queries/notifications'
import { useStatusesRealtime } from '@/lib/queries/statuses'
import { useMyFollowing } from '@/lib/queries/social'
import { useCollectionsUnseen } from '@/lib/queries/collections'
import { FeedbackDialog } from '@/components/social/FeedbackDialog'
import { PushPromptBanner } from '@/components/social/PushPromptBanner'
import { VerifiedBadge } from '@/components/social/VerifiedBadge'
import { useFeatureFlags } from '@/lib/queries/settings'

const NAV = [
  { to: '/app', label: 'Feed', icon: House, end: true },
  { to: '/app/explore', label: 'Explorer', icon: Compass },
  { to: '/app/collections', label: 'Bibliothèque', icon: Library, badge: 'course' },
  { to: '/app/messages', label: 'Messages', icon: MessageCircle, badge: 'messages' },
  { to: '/app/notifications', label: 'Notifications', icon: Bell, badge: 'notifs' },
  { to: '/app/me', label: 'Profil', icon: UserIcon },
]

function initials(profile) {
  const base = profile?.full_name || profile?.username || '?'
  return base
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('')
}

function screenTitle(pathname) {
  if (pathname === '/app') return 'Feed'
  if (pathname.startsWith('/app/explore')) return 'Explorer'
  if (pathname.startsWith('/app/collections')) return 'Bibliothèque'
  if (pathname.startsWith('/app/messages')) return 'Messages'
  if (pathname.startsWith('/app/notifications')) return 'Notifications'
  if (pathname.startsWith('/app/me') || pathname.startsWith('/app/u/'))
    return 'Profil'
  return 'Cirasphère'
}

export default function AppLayout() {
  useChatRealtime() // abonnement live au chat (badge + fils)
  useNotificationsRealtime() // abonnement live aux notifications (cloche)
  useStatusesRealtime() // abonnement live aux statuts (ajout/suppression)
  useMyFollowing() // préchauffe « qui je suis » → boutons Suivre sans flash

  const { pathname } = useLocation()
  const { data: unseenCollections } = useCollectionsUnseen()
  const unreadMessages = useTotalUnread()
  const unreadNotifs = useUnreadNotifCount()
  const hasCourseUpdates = (unseenCollections?.size ?? 0) > 0

  const flags = useFeatureFlags()
  const nav = NAV.filter((n) => flags.messaging || n.to !== '/app/messages')

  const badges = {
    course: hasCourseUpdates ? 'dot' : 0,
    messages: unreadMessages,
    notifs: unreadNotifs,
  }

  // Un fil de conversation ouvert masque l'en-tête et la barre mobile.
  const inThread = /^\/app\/messages\/.+/.test(pathname)

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[248px_1fr]">
      {/* ---- Sidebar desktop ---- */}
      <aside className="sticky top-0 hidden h-dvh flex-col gap-4 border-r border-border bg-card/30 px-3 py-5 lg:flex">
        <Link to="/app" className="flex items-center gap-2 px-2">
          <LogoMark className="size-7" />
          <span className="font-display text-[19px] font-semibold tracking-tight">
            Cirasphère
          </span>
        </Link>

        <SphereCard />

        <nav className="flex flex-1 flex-col gap-0.5">
          {nav.map((item) => (
            <SideLink key={item.to} {...item} badgeValue={badges[item.badge]} />
          ))}
        </nav>

        <div className="flex flex-col gap-2">
          <Link
            to="/app?compose=1"
            className="flex h-11 items-center justify-center gap-2 rounded-[14px] bg-primary font-semibold text-primary-foreground glow-primary transition-opacity hover:opacity-90"
          >
            <Share2 className="size-4" /> Partager
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle className="size-9 rounded-xl border border-border" />
            <AccountMenu variant="bar" />
          </div>
        </div>
      </aside>

      {/* ---- Colonne principale ---- */}
      <div className="flex min-h-dvh flex-col">
        {/* En-tête mobile */}
        {!inThread && (
          <header className="sticky top-0 z-30 flex items-center justify-between border-b border-border bg-background/90 px-4 py-2.5 backdrop-blur-md lg:hidden">
            <span className="font-display text-xl font-semibold tracking-tight">
              {screenTitle(pathname)}
            </span>
            <div className="flex items-center gap-0.5">
              <ThemeToggle className="size-11" />
              <NavLink
                to="/app/explore"
                aria-label="Rechercher"
                className="inline-flex size-11 items-center justify-center rounded-xl text-muted-foreground"
              >
                <Search className="size-5" />
              </NavLink>
              <IconLink to="/app/notifications" label="Notifications" badge={unreadNotifs}>
                <Bell className="size-5" />
              </IconLink>
              {flags.messaging && (
                <IconLink to="/app/messages" label="Messages" badge={unreadMessages}>
                  <MessageCircle className="size-5" />
                </IconLink>
              )}
            </div>
          </header>
        )}

        <main className="flex-1 pb-28 lg:pb-10">
          {/* la page Notifications a déjà son propre bouton d'activation */}
          {!inThread && pathname !== '/app/notifications' && <PushPromptBanner />}
          <Outlet />
        </main>
      </div>

      {/* ---- Barre du bas flottante (mobile) ---- */}
      {!inThread && (
        <nav className="fixed inset-x-3 bottom-3 z-40 flex h-[62px] items-center justify-around rounded-3xl border border-border bg-popover px-2 shadow-[0_18px_40px_-12px_rgba(0,0,0,.6)] backdrop-blur-md lg:hidden">
          <BottomLink to="/app" label="Feed" icon={House} end />
          <BottomLink to="/app/explore" label="Explorer" icon={Compass} />
          <Link
            to="/app?compose=1"
            aria-label="Partager"
            className="flex size-[46px] items-center justify-center rounded-2xl bg-primary text-primary-foreground glow-primary"
          >
            <Plus className="size-6" />
          </Link>
          <BottomLink
            to="/app/collections"
            label="Cours"
            icon={Library}
            dot={hasCourseUpdates}
          />
          <BottomLink to="/app/me" label="Profil" icon={UserIcon} />
        </nav>
      )}
    </div>
  )
}

/** Carte « Ta sphère » (sidebar) → profil. */
function SphereCard() {
  const { data: profile } = useMyProfile()
  const cells = Array.from({ length: 28 }, (_, i) => (i * 37) % 97 / 97)

  return (
    <Link
      to="/app/me"
      className="rounded-2xl border border-input p-3 transition-colors hover:border-primary-line"
      style={{
        background:
          'linear-gradient(160deg, var(--primary-soft), var(--card) 72%)',
      }}
    >
      <div className="flex items-center gap-2.5">
        {profile?.avatar_url ? (
          <img
            src={profile.avatar_url}
            alt=""
            className="size-[38px] rounded-full object-cover"
          />
        ) : (
          <span className="inline-flex size-[38px] items-center justify-center rounded-full bg-primary font-meta text-sm font-semibold text-primary-foreground">
            {initials(profile)}
          </span>
        )}
        <div className="min-w-0">
          <p className="flex items-center gap-1 truncate text-sm font-semibold">
            Ta sphère
            <VerifiedBadge verified={profile?.is_verified} />
          </p>
          <p className="truncate font-meta text-xs text-muted-foreground">
            @{profile?.username || '…'}
          </p>
        </div>
      </div>

      {/* mini-heatmap décorative 14×2 */}
      <div
        className="mt-3 grid gap-[3px]"
        style={{ gridTemplateColumns: 'repeat(14, minmax(0, 1fr))' }}
      >
        {cells.map((v, i) => (
          <span
            key={i}
            className="aspect-square rounded-[2px]"
            style={{
              background: `color-mix(in srgb, var(--primary) ${Math.round(
                12 + v * 70,
              )}%, var(--card-2))`,
            }}
          />
        ))}
      </div>

      <p className="mt-2 font-meta text-[11px] text-muted-foreground-2">
        {profile?.promo ? `${profile.promo} · ton espace` : 'ton espace perso'}
      </p>
    </Link>
  )
}

/** Menu « Compte » : profil, avis, déconnexion, suppression. */
function AccountMenu({ variant = 'bar' }) {
  const { user, signOut } = useAuth()
  const { data: profile } = useMyProfile()
  const navigate = useNavigate()
  const confirm = useConfirm()
  const deleteAccount = useDeleteMyAccount()
  const [feedbackOpen, setFeedbackOpen] = useState(false)

  const handleSignOut = async () => {
    await signOut()
    navigate('/')
  }

  const handleDeleteAccount = async () => {
    const ok = await confirm({
      title: 'Supprimer définitivement ton compte ?',
      description:
        'Tes posts, messages, statuts et abonnements seront effacés pour toujours, ainsi que tes cours. Un cours que tu partages avec des éditeurs est transmis au plus ancien d’entre eux. Cette action est irréversible.',
      confirmLabel: 'Supprimer mon compte',
    })
    if (!ok) return
    try {
      await deleteAccount.mutateAsync()
      await signOut()
      toast.success('Ton compte a été supprimé.')
      navigate('/')
    } catch (err) {
      toast.error(friendlyError(err, 'Suppression impossible.'))
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          className={cn(
            'inline-flex items-center outline-none focus-visible:ring-2 focus-visible:ring-ring',
            variant === 'bar'
              ? 'h-9 flex-1 justify-between gap-2 rounded-xl border border-border px-2.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground'
              : 'size-11 justify-center rounded-xl',
          )}
          aria-label="Mon compte"
        >
          {variant === 'bar' ? (
            <>
              <span className="truncate">Compte</span>
              <ChevronUp className="size-4 shrink-0" />
            </>
          ) : profile?.avatar_url ? (
            <img
              src={profile.avatar_url}
              alt=""
              className="size-8 rounded-full object-cover"
            />
          ) : (
            <span className="inline-flex size-8 items-center justify-center rounded-full bg-primary font-meta text-xs font-semibold text-primary-foreground">
              {initials(profile)}
            </span>
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          sideOffset={8}
          className="w-72 rounded-[18px] p-1.5"
        >
          {/* Carte profil (→ mon profil) */}
          <DropdownMenuItem
            asChild
            className="mb-1 rounded-[14px] bg-card-2 p-2.5 focus:bg-secondary"
          >
            <Link to="/app/me" className="flex items-center gap-3">
              <span className="shrink-0">
                {profile?.avatar_url ? (
                  <img
                    src={profile.avatar_url}
                    alt=""
                    className="size-10 rounded-full object-cover"
                  />
                ) : (
                  <span className="inline-flex size-10 items-center justify-center rounded-full bg-primary font-meta text-sm font-semibold text-primary-foreground">
                    {initials(profile)}
                  </span>
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1 truncate text-sm font-semibold">
                  <span className="truncate">
                    {profile?.full_name || profile?.username || 'Mon compte'}
                  </span>
                  <VerifiedBadge verified={profile?.is_verified} className="shrink-0" />
                </p>
                <p className="truncate font-meta text-xs text-muted-foreground-2">
                  {profile?.username ? `@${profile.username}` : user?.email}
                </p>
              </div>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground-2" />
            </Link>
          </DropdownMenuItem>

          {(profile?.role === 'admin' || profile?.role === 'superadmin') && (
            <DropdownMenuItem asChild className="gap-2.5 rounded-[12px] py-2">
              <Link to="/admin">
                <span className="inline-flex size-7 items-center justify-center rounded-lg bg-primary-soft text-primary">
                  <ShieldCheck className="size-4" />
                </span>
                Administration
              </Link>
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            onClick={() => setFeedbackOpen(true)}
            className="gap-2.5 rounded-[12px] py-2"
          >
            <span className="inline-flex size-7 items-center justify-center rounded-lg bg-secondary text-muted-foreground">
              <MessageSquareHeart className="size-4" />
            </span>
            Donner mon avis
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={handleSignOut}
            className="gap-2.5 rounded-[12px] py-2"
          >
            <span className="inline-flex size-7 items-center justify-center rounded-lg bg-secondary text-muted-foreground">
              <LogOut className="size-4" />
            </span>
            Se déconnecter
          </DropdownMenuItem>

          <DropdownMenuSeparator className="my-1.5" />

          <DropdownMenuItem
            variant="destructive"
            onClick={handleDeleteAccount}
            disabled={deleteAccount.isPending}
            className="gap-2.5 rounded-[12px] py-2"
          >
            <span className="inline-flex size-7 items-center justify-center rounded-lg bg-destructive/10 text-destructive">
              <Trash2 className="size-4" />
            </span>
            Supprimer mon compte
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <FeedbackDialog open={feedbackOpen} onOpenChange={setFeedbackOpen} />
    </>
  )
}

/** Bouton icône de l'en-tête mobile avec pastille braise. */
function IconLink({ to, label, badge = 0, children }) {
  return (
    <NavLink
      to={to}
      aria-label={label}
      className="relative inline-flex size-11 items-center justify-center rounded-xl text-muted-foreground"
    >
      {children}
      {badge > 0 && (
        <span className="absolute right-1.5 top-1.5 flex min-w-4 items-center justify-center rounded-full bg-ember px-1 font-meta text-[10px] font-semibold text-ember-foreground">
          {badge > 9 ? '9+' : badge}
        </span>
      )}
    </NavLink>
  )
}

/** Lien de la sidebar desktop. */
function SideLink({ to, label, icon: Icon, end, badgeValue }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        cn(
          'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
          isActive
            ? 'bg-accent text-foreground'
            : 'text-muted-foreground hover:bg-card-2 hover:text-foreground',
        )
      }
    >
      {({ isActive }) => (
        <>
          <span className="relative">
            <Icon className={cn('size-5', isActive && 'text-primary')} />
            {badgeValue === 'dot' && (
              <span className="absolute -right-1 -top-1 size-2 rounded-full bg-ember ring-2 ring-card" />
            )}
          </span>
          <span className="flex-1">{label}</span>
          {typeof badgeValue === 'number' && badgeValue > 0 && (
            <span className="flex min-w-5 items-center justify-center rounded-full bg-ember px-1.5 font-meta text-[11px] font-semibold text-ember-foreground">
              {badgeValue > 9 ? '9+' : badgeValue}
            </span>
          )}
        </>
      )}
    </NavLink>
  )
}

/** Lien de la barre du bas mobile. */
function BottomLink({ to, label, icon: Icon, end, dot }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        cn(
          'flex min-w-14 flex-col items-center gap-1 rounded-xl px-2 py-1 text-[10px] font-semibold transition-colors',
          isActive ? 'text-primary' : 'text-muted-foreground',
        )
      }
    >
      <span className="relative">
        <Icon className="size-5" />
        {dot && (
          <span className="absolute -right-1 -top-1 size-2 rounded-full bg-ember ring-2 ring-popover" />
        )}
      </span>
      {label}
    </NavLink>
  )
}
