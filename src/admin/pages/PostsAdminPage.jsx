import { useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { ChevronDown, Flag, Heart, MessageCircle, MessagesSquare, Trash2 } from 'lucide-react'
import { friendlyError } from '@/lib/errors'
import { supabase } from '@/lib/supabase'
import {
  useAdminDeleteComment,
  useAdminDeletePost,
  useAdminPostComments,
  useAdminPosts,
} from '@/lib/queries/admin'
import { useConfirm } from '@/components/ConfirmProvider'
import { UserAvatar } from '@/components/social/UserAvatar'
import { VerifiedBadge } from '@/components/social/VerifiedBadge'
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
import { fmtDateTime, fmtInt } from '@/admin/lib/format'

const LIMIT = 20
const mediaUrl = (path) => supabase.storage.from('post-media').getPublicUrl(path).data.publicUrl

export default function PostsAdminPage() {
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState('recent')
  const [offset, setOffset] = useState(0)
  const { data, isLoading, error, refetch } = useAdminPosts({ search, sort, offset, limit: LIMIT })
  const rows = data ?? []
  const total = rows[0]?.total_count ?? 0

  return (
    <>
      <PageHeader
        title="Publications"
        description="Toutes les publications du fil. Déplie une publication pour modérer ses commentaires."
      />
      <div className="mb-4 flex flex-col gap-3">
        <SearchField
          value={search}
          onChange={(v) => {
            setSearch(v)
            setOffset(0)
          }}
          placeholder="Texte de la publication ou pseudo"
        />
        <Pills
          label="Trier"
          value={sort}
          onChange={(v) => {
            setSort(v)
            setOffset(0)
          }}
          options={[
            { value: 'recent', label: 'Plus récentes' },
            { value: 'likes', label: 'Plus aimées' },
            { value: 'comments', label: 'Plus commentées' },
            { value: 'reports', label: 'Plus signalées' },
          ]}
        />
      </div>

      {error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : isLoading ? (
        <RowsSkeleton />
      ) : rows.length === 0 ? (
        <EmptyState icon={MessagesSquare} title="Aucune publication">
          Rien ne correspond à cette recherche.
        </EmptyState>
      ) : (
        <>
          <ul className="space-y-3">
            {rows.map((p) => (
              <PostRow key={p.id} post={p} />
            ))}
          </ul>
          <Pagination offset={offset} limit={LIMIT} total={total} onChange={setOffset} />
        </>
      )}
    </>
  )
}

function PostRow({ post }) {
  const [open, setOpen] = useState(false)
  const confirm = useConfirm()
  const del = useAdminDeletePost()
  const a = post.author ?? {}

  const remove = async () => {
    const ok = await confirm({
      title: 'Supprimer cette publication ?',
      description: 'Ses médias, j’aime et commentaires seront effacés. Cette action est irréversible.',
      confirmLabel: 'Supprimer',
    })
    if (!ok) return
    try {
      await del.mutateAsync({ id: post.id })
      toast.success('Publication supprimée.')
    } catch (err) {
      toast.error(friendlyError(err, 'Suppression impossible.'))
    }
  }

  return (
    <li className="rounded-[16px] border border-border bg-card">
      <div className="flex gap-3 p-4">
        <Link to={`/admin/users/${a.id}`} className="shrink-0">
          <UserAvatar profile={a} className="size-10" />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Link to={`/admin/users/${a.id}`} className="flex items-center gap-1 text-sm font-semibold hover:text-primary">
              {a.full_name || a.username}
              <VerifiedBadge verified={a.is_verified} className="size-3.5" />
            </Link>
            <span className="text-xs text-muted-foreground-2">@{a.username}</span>
            <span className="text-xs text-muted-foreground-2">{fmtDateTime(post.created_at)}</span>
            {post.reports_open > 0 && (
              <Tag tone="ember">
                <Flag className="size-3" /> {post.reports_open} signalement{post.reports_open > 1 ? 's' : ''}
              </Tag>
            )}
          </div>
          {post.body && <p className="mt-1.5 max-w-[70ch] text-sm whitespace-pre-wrap text-foreground-soft">{post.body}</p>}
          {post.media?.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {post.media.map((m) =>
                m.kind === 'video' ? (
                  <video key={m.id} src={mediaUrl(m.storage_path)} className="h-24 rounded-lg" muted />
                ) : (
                  <a key={m.id} href={mediaUrl(m.storage_path)} target="_blank" rel="noreferrer">
                    <img src={mediaUrl(m.storage_path)} alt="" className="h-24 w-24 rounded-lg object-cover" loading="lazy" />
                  </a>
                ),
              )}
            </div>
          )}
          <div className="mt-2.5 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Heart className="size-3.5" /> {fmtInt(post.like_count)}
            </span>
            <button
              type="button"
              onClick={() => setOpen((o) => !o)}
              aria-expanded={open}
              className="inline-flex items-center gap-1 tabular-nums hover:text-foreground"
            >
              <MessageCircle className="size-3.5" /> {fmtInt(post.comment_count)} commentaires
              <ChevronDown className={cn('size-3.5 transition-transform', open && 'rotate-180')} />
            </button>
            <Link to={`/app?post=${post.id}`} className="hover:text-foreground">
              Voir dans le fil
            </Link>
          </div>
        </div>
        <button
          type="button"
          onClick={remove}
          disabled={del.isPending}
          aria-label="Supprimer la publication"
          className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
        >
          <Trash2 className="size-4" />
        </button>
      </div>
      {open && <Comments postId={post.id} />}
    </li>
  )
}

function Comments({ postId }) {
  const { data, isLoading } = useAdminPostComments(postId)
  const del = useAdminDeleteComment()
  const confirm = useConfirm()

  const remove = async (c) => {
    const ok = await confirm({
      title: 'Supprimer ce commentaire ?',
      description: 'Cette action est irréversible.',
      confirmLabel: 'Supprimer',
    })
    if (!ok) return
    try {
      await del.mutateAsync({ id: c.id })
      toast.success('Commentaire supprimé.')
    } catch (err) {
      toast.error(friendlyError(err, 'Suppression impossible.'))
    }
  }

  return (
    <div className="border-t border-border px-4 py-3">
      {isLoading ? (
        <p className="text-sm text-muted-foreground">Chargement…</p>
      ) : !data?.length ? (
        <p className="text-sm text-muted-foreground">Aucun commentaire.</p>
      ) : (
        <ul className="space-y-2.5">
          {data.map((c) => (
            <li key={c.id} className="flex items-start gap-2.5">
              <UserAvatar profile={c.author} className="size-7" />
              <div className="min-w-0 flex-1 rounded-xl bg-card-2 px-3 py-2">
                <p className="text-xs">
                  <span className="font-semibold">{c.author?.full_name || c.author?.username}</span>{' '}
                  <span className="text-muted-foreground-2">{fmtDateTime(c.created_at)}</span>
                </p>
                <p className="mt-0.5 text-sm whitespace-pre-wrap">{c.body}</p>
              </div>
              <button
                type="button"
                onClick={() => remove(c)}
                aria-label="Supprimer le commentaire"
                className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:text-destructive"
              >
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
