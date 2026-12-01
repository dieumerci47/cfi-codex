import { useState } from 'react'
import { Megaphone, X } from 'lucide-react'
import { formatDistanceToNow } from 'date-fns'
import { fr } from 'date-fns/locale'
import { cn } from '@/lib/utils'

/**
 * Notification « annonce de l'école » (envoyée depuis l'admin) : pas d'acteur
 * mis en avant, on affiche le titre et le message, dépliable.
 */
export function AnnouncementNotice({ n, onRead, onDelete, compact = false }) {
  const [open, setOpen] = useState(false)
  const a = n.announcement
  const body = a?.body ?? ''
  const long = body.length > 140

  return (
    <div
      className={cn(
        'group relative flex items-start gap-3 transition-colors',
        compact
          ? cn('border-b border-border/60 px-4 py-3 hover:bg-accent/50', !n.read && 'bg-primary/5')
          : cn(
              'rounded-[18px] border px-4 py-3',
              n.read ? 'border-border bg-card' : 'border-primary-line bg-primary-soft',
            ),
      )}
    >
      {onDelete && (
        <button
          onClick={(e) => {
            e.stopPropagation()
            onDelete()
          }}
          aria-label="Supprimer la notification"
          className="absolute top-1.5 right-1.5 z-10 inline-flex size-6 items-center justify-center rounded-md text-muted-foreground transition-opacity hover:bg-accent hover:text-foreground focus-visible:opacity-100 lg:opacity-0 lg:group-hover:opacity-100"
        >
          <X className="size-3.5" />
        </button>
      )}
      <span
        className={cn(
          'inline-flex shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground',
          compact ? 'size-9' : 'size-11',
        )}
      >
        <Megaphone className={compact ? 'size-4' : 'size-5'} />
      </span>
      <button
        type="button"
        onClick={() => {
          setOpen((o) => !o)
          if (!n.read) onRead?.()
        }}
        className="min-w-0 flex-1 pr-6 text-left"
      >
        <p className="text-xs font-medium text-primary">Annonce de l’école</p>
        <p className="text-sm leading-snug font-semibold">{a?.title ?? 'Annonce'}</p>
        {body && (
          <p
            className={cn(
              'mt-0.5 text-sm whitespace-pre-wrap text-foreground-soft',
              !open && long && 'line-clamp-2',
            )}
          >
            {body}
          </p>
        )}
        <p className="mt-1 font-meta text-xs text-muted-foreground">
          {formatDistanceToNow(new Date(n.created_at), { addSuffix: true, locale: fr })}
          {long && !open && ' — lire la suite'}
        </p>
      </button>
      {!n.read && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-ember" />}
    </div>
  )
}
