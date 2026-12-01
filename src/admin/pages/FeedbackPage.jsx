import { useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { Bug, Check, Eye, Lightbulb, MessageSquareHeart, MoreHorizontal, Sparkles, Trash2, Undo2 } from 'lucide-react'
import { friendlyError } from '@/lib/errors'
import { useAdminFeedback, useDeleteFeedback, useSetFeedbackStatus } from '@/lib/queries/admin'
import { useConfirm } from '@/components/ConfirmProvider'
import { UserAvatar } from '@/components/social/UserAvatar'
import { VerifiedBadge } from '@/components/social/VerifiedBadge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import {
  EmptyState,
  ErrorState,
  PageHeader,
  Pagination,
  Pills,
  RowsSkeleton,
  SearchField,
  Tag,
} from '@/admin/components/ui'
import { fmtAgo, fmtDateTime } from '@/admin/lib/format'

const LIMIT = 30

/** Mêmes catégories que le formulaire « Donner mon avis » de l'app. */
const CATEGORIES = {
  ux: { label: 'Expérience', icon: Sparkles, tone: 'primary' },
  bug: { label: 'Bug', icon: Bug, tone: 'danger' },
  idea: { label: 'Idée', icon: Lightbulb, tone: 'ember' },
  other: { label: 'Autre', icon: MessageSquareHeart, tone: 'neutral' },
}

const STATUS = {
  new: { label: 'Nouveau', tone: 'ember' },
  read: { label: 'Lu', tone: 'neutral' },
  done: { label: 'Traité', tone: 'primary' },
}

export default function FeedbackPage() {
  const [status, setStatus] = useState('new')
  const [category, setCategory] = useState('')
  const [search, setSearch] = useState('')
  const [offset, setOffset] = useState(0)
  const { data, isLoading, error, refetch } = useAdminFeedback({
    status,
    category,
    search,
    offset,
    limit: LIMIT,
  })
  const rows = data ?? []
  const total = rows[0]?.total_count ?? 0
  const reset = (fn) => (v) => {
    fn(v)
    setOffset(0)
  }

  return (
    <>
      <PageHeader
        title="Avis"
        description="Ce que les membres envoient depuis « Donner mon avis » : bugs, idées et retours sur l’expérience."
      />
      <div className="mb-4 flex flex-col gap-3">
        <SearchField value={search} onChange={reset(setSearch)} placeholder="Texte de l’avis ou pseudo" />
        <div className="flex flex-wrap gap-3">
          <Pills
            label="Statut"
            value={status}
            onChange={reset(setStatus)}
            options={[
              { value: 'new', label: 'Nouveaux' },
              { value: 'read', label: 'Lus' },
              { value: 'done', label: 'Traités' },
              { value: '', label: 'Tous' },
            ]}
          />
          <Pills
            label="Catégorie"
            value={category}
            onChange={reset(setCategory)}
            options={[
              { value: '', label: 'Toutes' },
              ...Object.entries(CATEGORIES).map(([value, c]) => ({ value, label: c.label })),
            ]}
          />
        </div>
      </div>

      {error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : isLoading ? (
        <RowsSkeleton />
      ) : rows.length === 0 ? (
        <EmptyState icon={MessageSquareHeart} title={status === 'new' ? 'Aucun nouvel avis' : 'Aucun avis'}>
          {status === 'new'
            ? 'Tout est lu. Les prochains avis des membres arriveront ici.'
            : 'Change de filtre pour voir les autres avis.'}
        </EmptyState>
      ) : (
        <>
          <ul className="space-y-3">
            {rows.map((f) => (
              <FeedbackCard key={f.id} f={f} />
            ))}
          </ul>
          <Pagination offset={offset} limit={LIMIT} total={total} onChange={setOffset} />
        </>
      )}
    </>
  )
}

function FeedbackCard({ f }) {
  const setStatus = useSetFeedbackStatus()
  const del = useDeleteFeedback()
  const confirm = useConfirm()
  const [noting, setNoting] = useState(false)
  const [note, setNote] = useState(f.admin_note ?? '')
  const cat = CATEGORIES[f.category] ?? CATEGORIES.other
  const CatIcon = cat.icon
  const st = STATUS[f.status] ?? STATUS.new
  const a = f.author

  const update = async (status, msg, withNote) => {
    try {
      await setStatus.mutateAsync({ id: f.id, status, note: withNote ? note : null })
      toast.success(msg)
      setNoting(false)
    } catch (err) {
      toast.error(friendlyError(err, 'Mise à jour impossible.'))
    }
  }

  const remove = async () => {
    const ok = await confirm({
      title: 'Supprimer cet avis ?',
      description: 'Il disparaît de la liste. Cette action est irréversible.',
      confirmLabel: 'Supprimer',
    })
    if (!ok) return
    try {
      await del.mutateAsync({ id: f.id })
      toast.success('Avis supprimé.')
    } catch (err) {
      toast.error(friendlyError(err, 'Suppression impossible.'))
    }
  }

  return (
    <li
      className={cn(
        'rounded-[16px] border bg-card p-4',
        f.status === 'new' ? 'border-ember/40' : 'border-border',
      )}
    >
      <div className="flex items-start gap-3">
        <span
          className={cn(
            'inline-flex size-10 shrink-0 items-center justify-center rounded-xl',
            cat.tone === 'danger' && 'bg-destructive/12 text-destructive',
            cat.tone === 'ember' && 'bg-ember/12 text-ember',
            cat.tone === 'primary' && 'bg-primary-soft text-primary',
            cat.tone === 'neutral' && 'bg-secondary text-muted-foreground',
          )}
          aria-hidden="true"
        >
          <CatIcon className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Tag tone={cat.tone}>{cat.label}</Tag>
            <Tag tone={st.tone}>{st.label}</Tag>
            <span className="ml-auto text-xs text-muted-foreground-2" title={fmtDateTime(f.created_at)}>
              {fmtAgo(f.created_at)}
            </span>
          </div>
          <p className="mt-2 max-w-[75ch] text-[15px] leading-relaxed whitespace-pre-wrap text-foreground-soft">
            {f.message}
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            {a ? (
              <Link to={`/admin/users/${a.id}`} className="inline-flex items-center gap-1.5 hover:text-foreground">
                <UserAvatar profile={a} className="size-5" />
                <span className="font-medium text-foreground">{a.full_name || a.username}</span>
                <VerifiedBadge verified={a.is_verified} className="size-3" />
                {a.username && <span>@{a.username}</span>}
                {a.promo && <span>— {a.promo}</span>}
              </Link>
            ) : (
              <span>Compte supprimé</span>
            )}
            {a?.email && (
              <a href={`mailto:${a.email}`} className="hover:text-foreground">
                {a.email}
              </a>
            )}
            {f.handler && f.status !== 'new' && (
              <span>
                {f.status === 'done' ? 'Traité' : 'Lu'} par @{f.handler.username}
              </span>
            )}
          </div>

          {f.admin_note && !noting && (
            <p className="mt-3 rounded-xl border border-border bg-card-2 px-3 py-2 text-sm">
              <span className="font-medium">Note interne :</span> {f.admin_note}
            </p>
          )}

          {noting && (
            <div className="mt-3 space-y-2">
              <label className="text-sm font-medium" htmlFor={`note-${f.id}`}>
                Note interne (visible seulement par les admins)
              </label>
              <textarea
                id={`note-${f.id}`}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={2}
                maxLength={500}
                placeholder="Corrigé dans la v2.3, ajouté à la feuille de route…"
                className="w-full resize-none rounded-xl border border-border bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
              />
              <div className="flex gap-2">
                <Button size="sm" onClick={() => update('done', 'Avis marqué traité.', true)} disabled={setStatus.isPending}>
                  <Check /> Marquer traité
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setNoting(false)}>
                  Annuler
                </Button>
              </div>
            </div>
          )}
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label="Actions sur cet avis"
            className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground outline-none hover:bg-card-2 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <MoreHorizontal className="size-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56 rounded-[14px] p-1.5">
            {f.status === 'new' && (
              <DropdownMenuItem onClick={() => update('read', 'Avis marqué lu.')}>
                <Eye /> Marquer lu
              </DropdownMenuItem>
            )}
            {f.status !== 'done' && (
              <DropdownMenuItem onClick={() => setNoting(true)}>
                <Check /> Marquer traité…
              </DropdownMenuItem>
            )}
            {f.status !== 'new' && (
              <DropdownMenuItem onClick={() => update('new', 'Avis remis en « nouveau ».')}>
                <Undo2 /> Remettre en nouveau
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onClick={remove}>
              <Trash2 /> Supprimer
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {f.status === 'new' && !noting && (
        <div className="mt-3 flex flex-wrap justify-end gap-2 border-t border-border pt-3">
          <Button variant="ghost" size="sm" onClick={() => update('read', 'Avis marqué lu.')}>
            <Eye /> Marquer lu
          </Button>
          <Button size="sm" onClick={() => setNoting(true)}>
            <Check /> Marquer traité
          </Button>
        </div>
      )}
    </li>
  )
}
