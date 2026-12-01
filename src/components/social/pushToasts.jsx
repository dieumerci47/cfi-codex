import { toast } from 'sonner'
import { MessageCircle } from 'lucide-react'

import { cn } from '@/lib/utils'
import { notifMeta } from '@/lib/notifMeta'
import { UserAvatar } from '@/components/social/UserAvatar'

/** Carte de toast « push » : avatar + titre + aperçu, cliquable. */
function PushCard({ id, actor, icon: Icon, accent, title, body, onClick }) {
  return (
    <button
      onClick={() => {
        toast.dismiss(id)
        onClick?.()
      }}
      className="flex w-full items-start gap-3 rounded-xl border border-border bg-card/95 p-3 text-left shadow-lg shadow-black/25 backdrop-blur transition-colors hover:bg-accent/60"
    >
      <div className="relative shrink-0">
        <UserAvatar profile={actor} className="size-9" />
        <span
          className={cn(
            'absolute -bottom-1 -right-1 inline-flex size-4 items-center justify-center rounded-full bg-card ring-1 ring-background',
            accent,
          )}
        >
          <Icon className="size-3" />
        </span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{title}</p>
        {body && <p className="truncate text-xs text-muted-foreground">{body}</p>}
      </div>
    </button>
  )
}

/** Toast d'un nouveau message reçu. */
export function pushMessageToast({ actor, title, body, onClick }) {
  toast.custom(
    (id) => (
      <PushCard
        id={id}
        actor={actor}
        icon={MessageCircle}
        accent="text-primary"
        title={title || actor?.full_name || `@${actor?.username}` || 'Nouveau message'}
        body={body}
        onClick={onClick}
      />
    ),
    { duration: 5000 },
  )
}

/** Toast d'une nouvelle notification reçue. */
export function pushNotifToast({ type, actor, detail, onClick }) {
  const m = notifMeta(type)
  const name =
    type === 'announcement'
      ? 'Annonce de l’école'
      : actor?.full_name || (actor?.username && `@${actor.username}`)
  toast.custom(
    (id) => (
      <PushCard
        id={id}
        actor={actor}
        icon={m.icon}
        accent={m.color}
        title={name || 'Notification'}
        body={detail || m.toast || m.text}
        onClick={onClick}
      />
    ),
    { duration: 5000 },
  )
}
