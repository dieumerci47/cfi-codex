import { useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { CircleDashed, Eye, Flag, Trash2 } from 'lucide-react'
import { formatDistanceToNowStrict } from 'date-fns'
import { fr } from 'date-fns/locale'
import { friendlyError } from '@/lib/errors'
import { supabase } from '@/lib/supabase'
import { useAdminDeleteStatus, useAdminStatuses } from '@/lib/queries/admin'
import { useConfirm } from '@/components/ConfirmProvider'
import { UserAvatar } from '@/components/social/UserAvatar'
import {
  EmptyState,
  ErrorState,
  PageHeader,
  Pills,
  RowsSkeleton,
  Tag,
} from '@/admin/components/ui'
import { fmtInt } from '@/admin/lib/format'

const mediaUrl = (path) => supabase.storage.from('status-media').getPublicUrl(path).data.publicUrl

export default function StatusesAdminPage() {
  const [active, setActive] = useState(true)
  const { data, isLoading, error, refetch } = useAdminStatuses(active)
  const del = useAdminDeleteStatus()
  const confirm = useConfirm()

  const remove = async (s) => {
    const ok = await confirm({
      title: 'Supprimer ce statut ?',
      description: 'Il disparaît immédiatement pour tous les abonnés.',
      confirmLabel: 'Supprimer',
    })
    if (!ok) return
    try {
      await del.mutateAsync({ id: s.id })
      toast.success('Statut supprimé.')
    } catch (err) {
      toast.error(friendlyError(err, 'Suppression impossible.'))
    }
  }

  return (
    <>
      <PageHeader title="Statuts" description="Les statuts éphémères (24 h) publiés par les membres." />
      <div className="mb-4">
        <Pills
          label="Période"
          value={active ? 'active' : 'all'}
          onChange={(v) => setActive(v === 'active')}
          options={[
            { value: 'active', label: 'En ligne' },
            { value: 'all', label: 'Tous, y compris expirés' },
          ]}
        />
      </div>

      {error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : isLoading ? (
        <RowsSkeleton />
      ) : !data?.length ? (
        <EmptyState icon={CircleDashed} title="Aucun statut en ligne">
          Les statuts publiés dans les dernières 24 heures apparaîtront ici.
        </EmptyState>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {data.map((s) => {
            const expired = new Date(s.expires_at) < new Date()
            return (
              <li key={s.id} className="overflow-hidden rounded-[16px] border border-border bg-card">
                <div
                  className="relative flex aspect-[9/14] items-center justify-center overflow-hidden p-4 text-center"
                  style={{ background: s.media_path ? '#000' : s.background || 'var(--primary)' }}
                >
                  {s.media_path ? (
                    <img src={mediaUrl(s.media_path)} alt="" className="absolute inset-0 size-full object-cover" loading="lazy" />
                  ) : (
                    <p className="line-clamp-6 text-sm font-semibold text-white">{s.caption}</p>
                  )}
                  {s.media_path && s.caption && (
                    <p className="absolute inset-x-0 bottom-0 line-clamp-2 bg-black/55 px-2 py-1.5 text-xs text-white">{s.caption}</p>
                  )}
                  <button
                    type="button"
                    onClick={() => remove(s)}
                    aria-label="Supprimer le statut"
                    className="absolute top-2 right-2 inline-flex size-8 items-center justify-center rounded-full bg-black/55 text-white hover:bg-destructive"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
                <div className="space-y-1.5 p-3">
                  <Link to={`/admin/users/${s.author?.id}`} className="flex items-center gap-2 text-sm">
                    <UserAvatar profile={s.author} className="size-6" />
                    <span className="truncate font-medium">{s.author?.full_name || s.author?.username}</span>
                  </Link>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Eye className="size-3.5" /> {fmtInt(s.views)}
                    </span>
                    <span>
                      {expired
                        ? 'expiré'
                        : `expire dans ${formatDistanceToNowStrict(new Date(s.expires_at), { locale: fr })}`}
                    </span>
                    {s.reports_open > 0 && (
                      <Tag tone="ember">
                        <Flag className="size-3" /> {s.reports_open}
                      </Tag>
                    )}
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
