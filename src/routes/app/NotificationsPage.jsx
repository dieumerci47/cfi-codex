import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Bell,
  BellOff,
  BellRing,
  CheckCheck,
  FilePlus2,
  FolderTree,
  Heart,
  Loader2,
  MessageCircle,
  UserPlus,
  X,
} from 'lucide-react'
import { formatDistanceToNow, isToday, isThisWeek } from 'date-fns'
import { fr } from 'date-fns/locale'
import { toast } from 'sonner'

import { cn } from '@/lib/utils'
import { friendlyError } from '@/lib/errors'
import { getPushState, enablePush, disablePush } from '@/lib/push'
import {
  useNotifications,
  useUnreadNotifCount,
  useMarkNotifsRead,
  useMarkNotifRead,
  useDeleteNotif,
} from '@/lib/queries/notifications'
import { UserAvatar } from '@/components/social/UserAvatar'
import { VerifiedBadge } from '@/components/social/VerifiedBadge'

const META = {
  follow: { icon: UserPlus, color: 'text-primary', text: 'a commencé à te suivre' },
  like: { icon: Heart, color: 'text-ember', text: 'a aimé ta publication' },
  comment: {
    icon: MessageCircle,
    color: 'text-primary',
    text: 'a commenté ta publication',
  },
  collection_invite: {
    icon: FolderTree,
    color: 'text-primary',
    text: 't’a ajouté comme éditeur de',
  },
  collection_change: { icon: FilePlus2, color: 'text-ember', text: 'a modifié' },
}

const FILTERS = [
  { id: 'all', label: 'Tout' },
  { id: 'course', label: 'Cours', types: ['collection_invite', 'collection_change'] },
  { id: 'social', label: 'Social', types: ['follow', 'like', 'comment'] },
]

function destOf(n) {
  switch (n.type) {
    case 'follow':
      return n.actor?.username ? `/app/u/${n.actor.username}` : '/app/explore'
    case 'like':
      return n.post_id ? `/app?post=${n.post_id}` : '/app'
    case 'comment':
      return n.post_id
        ? `/app?post=${n.post_id}${n.comment_id ? `&c=${n.comment_id}` : ''}`
        : '/app'
    case 'collection_invite':
      return n.collection ? `/app/collections/${n.collection.id}` : '/app/collections'
    case 'collection_change':
      return n.collection
        ? `/app/collections/${n.collection.id}${
            n.resource_id ? `?focus=${n.resource_id}` : ''
          }`
        : '/app/collections'
    default:
      return '/app'
  }
}

export default function NotificationsPage() {
  const { data: notifications } = useNotifications()
  const unread = useUnreadNotifCount()
  const markAll = useMarkNotifsRead()
  const [filter, setFilter] = useState('all')

  const groups = useMemo(() => {
    const def = FILTERS.find((f) => f.id === filter)
    const list = (notifications ?? []).filter(
      (n) => !def?.types || def.types.includes(n.type),
    )
    const today = list.filter((n) => isToday(new Date(n.created_at)))
    const week = list.filter(
      (n) =>
        !isToday(new Date(n.created_at)) &&
        isThisWeek(new Date(n.created_at), { locale: fr }),
    )
    const older = list.filter(
      (n) => !isThisWeek(new Date(n.created_at), { locale: fr }),
    )
    return { today, week, older }
  }, [notifications, filter])

  const isEmpty =
    groups.today.length + groups.week.length + groups.older.length === 0

  return (
    <div className="mx-auto max-w-[760px] px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl font-semibold sm:text-5xl">Notifications</h1>
          <p className="mt-1 font-meta text-sm text-muted-foreground">
            {unread > 0 ? `${unread} non lue${unread > 1 ? 's' : ''}` : 'tout est à jour'}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
          <PushToggle />
          {unread > 0 && (
            <button
              onClick={() => markAll.mutate()}
              className="inline-flex items-center gap-1.5 rounded-full border border-border-strong px-3 py-1.5 font-meta text-xs text-muted-foreground transition-colors hover:text-foreground"
            >
              <CheckCheck className="size-3.5" /> Tout marquer lu
            </button>
          )}
        </div>
      </div>

      <div className="mt-5 flex gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            onClick={() => setFilter(f.id)}
            className={cn(
              'rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors',
              filter === f.id
                ? 'bg-foreground text-background'
                : 'border border-border text-muted-foreground hover:text-foreground',
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      {isEmpty ? (
        <div className="mt-16 flex flex-col items-center gap-3 text-center">
          <span className="inline-flex size-12 items-center justify-center rounded-full bg-secondary/60 text-muted-foreground">
            <Bell className="size-5" />
          </span>
          <p className="text-sm text-muted-foreground">
            Pas encore de notifications.
          </p>
        </div>
      ) : (
        <div className="mt-6 space-y-6">
          <Group title="Aujourd’hui" items={groups.today} />
          <Group title="Cette semaine" items={groups.week} />
          <Group title="Plus ancien" items={groups.older} />
        </div>
      )}
    </div>
  )
}

/** Active/désactive les notifications push sur CET appareil. */
function PushToggle() {
  const [state, setState] = useState('loading') // loading|unsupported|denied|enabled|disabled
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    getPushState().then(setState)
  }, [])

  if (state === 'loading' || state === 'unsupported') return null

  if (state === 'denied') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 font-meta text-xs text-muted-foreground-2">
        <BellOff className="size-3.5" /> Notifications bloquées
      </span>
    )
  }

  const enabled = state === 'enabled'

  const toggle = async () => {
    setBusy(true)
    try {
      if (enabled) {
        setState(await disablePush())
        toast.success('Notifications désactivées sur cet appareil')
      } else {
        setState(await enablePush())
        toast.success('Notifications activées sur cet appareil ✦')
      }
    } catch (err) {
      if (err?.message === 'denied') {
        toast.error('Autorise les notifications dans ton navigateur pour les recevoir.')
      } else {
        toast.error(friendlyError(err, 'Impossible d’activer les notifications.'))
      }
      setState(await getPushState())
    } finally {
      setBusy(false)
    }
  }

  return (
    <button
      onClick={toggle}
      disabled={busy}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-meta text-xs font-medium transition-colors disabled:opacity-60',
        enabled
          ? 'border border-primary-line bg-primary-soft text-primary'
          : 'border border-border-strong text-muted-foreground hover:text-foreground',
      )}
    >
      {busy ? (
        <Loader2 className="size-3.5 animate-spin" />
      ) : enabled ? (
        <BellRing className="size-3.5" />
      ) : (
        <Bell className="size-3.5" />
      )}
      {enabled ? 'Notifs activées' : 'Activer sur cet appareil'}
    </button>
  )
}

function Group({ title, items }) {
  if (!items.length) return null
  return (
    <section>
      <h2 className="mb-2 font-meta text-xs uppercase tracking-wide text-muted-foreground-2">
        {title}
      </h2>
      <div className="space-y-2">
        {items.map((n) => (
          <NotificationCard key={n.id} n={n} />
        ))}
      </div>
    </section>
  )
}

function NotificationCard({ n }) {
  const navigate = useNavigate()
  const markOne = useMarkNotifRead()
  const removeOne = useDeleteNotif()
  const meta = META[n.type] ?? META.follow
  const Icon = meta.icon
  const name = n.actor?.full_name || `@${n.actor?.username}`

  const go = () => {
    if (!n.read) markOne.mutate(n.id)
    navigate(destOf(n))
  }

  return (
    <div
      className={cn(
        'group relative flex items-start gap-3 rounded-[18px] border px-4 py-3 transition-colors',
        n.read
          ? 'border-border bg-card hover:bg-card-2'
          : 'border-border-strong bg-card-2',
      )}
    >
      <button
        onClick={(e) => {
          e.stopPropagation()
          removeOne.mutate(n.id)
        }}
        aria-label="Supprimer la notification"
        className="absolute right-2 top-2 z-10 inline-flex size-6 items-center justify-center rounded-md text-muted-foreground transition-opacity hover:bg-accent hover:text-foreground lg:opacity-0 lg:group-hover:opacity-100"
      >
        <X className="size-3.5" />
      </button>

      <div className="relative shrink-0">
        <UserAvatar profile={n.actor} className="size-11" />
        <span
          className={cn(
            'absolute -bottom-1 -right-1 inline-flex size-5 items-center justify-center rounded-full bg-card ring-1 ring-background',
            meta.color,
          )}
        >
          <Icon className="size-3" />
        </span>
      </div>

      <div className="min-w-0 flex-1">
        <p className="pr-6 text-sm leading-snug">
          {n.actor?.username ? (
            <Link
              to={`/app/u/${n.actor.username}`}
              className="inline-flex items-center gap-1 font-medium hover:text-primary"
            >
              {name}
              <VerifiedBadge verified={n.actor?.is_verified} className="size-3" />
            </Link>
          ) : (
            <span className="font-medium">{name}</span>
          )}{' '}
          <button onClick={go} className="text-left hover:underline">
            {meta.text}
            {n.type === 'collection_change' && n.resource?.name && (
              <span className="font-medium"> {n.resource.name}</span>
            )}
            {(n.type === 'collection_invite' || n.type === 'collection_change') &&
              n.collection && (
                <span>
                  {' '}
                  dans <span className="font-medium">« {n.collection.title} »</span>
                </span>
              )}
          </button>
        </p>
        <button
          onClick={go}
          className="mt-0.5 block font-meta text-xs text-muted-foreground hover:text-foreground"
        >
          {formatDistanceToNow(new Date(n.created_at), {
            addSuffix: true,
            locale: fr,
          })}
        </button>
      </div>

      {!n.read && (
        <span className="mt-1.5 size-2 shrink-0 rounded-full bg-ember" />
      )}
    </div>
  )
}
