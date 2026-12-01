import { useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { Check, Eye, Flag, Lock, ShieldAlert, Trash2, X } from 'lucide-react'
import { friendlyError } from '@/lib/errors'
import { supabase } from '@/lib/supabase'
import {
  useAdminDeleteCollection,
  useAdminDeleteComment,
  useAdminDeletePost,
  useAdminDeleteResource,
  useAdminDeleteStatus,
  useAdminReports,
  useDeleteReportedMessage,
  useReportedMessage,
  useResolveReport,
} from '@/lib/queries/admin'
import { useConfirm } from '@/components/ConfirmProvider'
import { UserAvatar } from '@/components/social/UserAvatar'
import { Button } from '@/components/ui/button'
import {
  EmptyState,
  ErrorState,
  PageHeader,
  Pagination,
  Pills,
  RowsSkeleton,
  Tag,
} from '@/admin/components/ui'
import { fmtAgo, fmtDateTime, REPORT_STATUS, TARGET_LABEL } from '@/admin/lib/format'

const LIMIT = 20

const TYPES = [
  { value: '', label: 'Tous' },
  { value: 'post', label: 'Publications' },
  { value: 'comment', label: 'Commentaires' },
  { value: 'collection', label: 'Cours' },
  { value: 'resource', label: 'Fichiers' },
  { value: 'profile', label: 'Profils' },
  { value: 'status', label: 'Statuts' },
  { value: 'message', label: 'Messages' },
]

export default function ReportsPage() {
  const [status, setStatus] = useState('open')
  const [type, setType] = useState('')
  const [offset, setOffset] = useState(0)
  const { data, isLoading, error, refetch } = useAdminReports({ status, type, offset, limit: LIMIT })
  const rows = data ?? []
  const total = rows[0]?.total_count ?? 0

  return (
    <>
      <PageHeader
        title="Signalements"
        description="Les contenus signalés par les membres. Supprimer un contenu clôt automatiquement ses signalements."
      />
      <div className="mb-4 flex flex-col gap-2.5">
        <Pills
          label="Statut"
          value={status}
          onChange={(v) => {
            setStatus(v)
            setOffset(0)
          }}
          options={[
            { value: 'open', label: 'Ouverts' },
            { value: 'in_review', label: 'En cours' },
            { value: 'resolved', label: 'Résolus' },
            { value: 'rejected', label: 'Rejetés' },
            { value: '', label: 'Tous' },
          ]}
        />
        <Pills
          label="Type de contenu"
          value={type}
          onChange={(v) => {
            setType(v)
            setOffset(0)
          }}
          options={TYPES}
        />
      </div>

      {error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : isLoading ? (
        <RowsSkeleton />
      ) : rows.length === 0 ? (
        <EmptyState icon={Flag} title={status === 'open' ? 'Aucun signalement en attente' : 'Aucun signalement'}>
          {status === 'open' ? 'La file est vide. Les nouveaux signalements apparaîtront ici.' : 'Change de filtre pour voir les autres.'}
        </EmptyState>
      ) : (
        <>
          <ul className="space-y-3">
            {rows.map((r) => (
              <ReportCard key={r.id} r={r} />
            ))}
          </ul>
          <Pagination offset={offset} limit={LIMIT} total={total} onChange={setOffset} />
        </>
      )}
    </>
  )
}

function targetLink(r) {
  const p = r.preview ?? {}
  switch (r.target_type) {
    case 'post':
      return `/app?post=${r.target_id}`
    case 'comment':
      return p.post_id ? `/app?post=${p.post_id}&c=${r.target_id}` : null
    case 'collection':
      return `/admin/collections/${r.target_id}`
    case 'resource':
      return p.collection_id ? `/admin/collections/${p.collection_id}` : null
    case 'profile':
      return `/admin/users/${r.target_id}`
    case 'status':
      return '/admin/statuses'
    default:
      return null
  }
}

function ReportCard({ r }) {
  const confirm = useConfirm()
  const resolve = useResolveReport()
  const delPost = useAdminDeletePost()
  const delComment = useAdminDeleteComment()
  const delCollection = useAdminDeleteCollection()
  const delResource = useAdminDeleteResource()
  const delStatus = useAdminDeleteStatus()
  const delMessage = useDeleteReportedMessage()
  const readMessage = useReportedMessage()
  const [message, setMessage] = useState(null)

  const st = REPORT_STATUS[r.status]
  const exists = !!r.preview?.exists
  const closed = r.status === 'resolved' || r.status === 'rejected'
  const link = exists ? targetLink(r) : null
  const owner = r.target_owner

  const setStatus = async (s, msg) => {
    try {
      await resolve.mutateAsync({ id: r.id, status: s })
      toast.success(msg)
    } catch (err) {
      toast.error(friendlyError(err, 'Mise à jour impossible.'))
    }
  }

  const deleteContent = async () => {
    const ok = await confirm({
      title: `Supprimer ce contenu (${TARGET_LABEL[r.target_type].toLowerCase()}) ?`,
      description: 'Le contenu est effacé pour tout le monde et le signalement est marqué résolu.',
      confirmLabel: 'Supprimer le contenu',
    })
    if (!ok) return
    const map = {
      post: () => delPost.mutateAsync({ id: r.target_id }),
      comment: () => delComment.mutateAsync({ id: r.target_id }),
      collection: () => delCollection.mutateAsync({ id: r.target_id }),
      resource: () => delResource.mutateAsync({ id: r.target_id }),
      status: () => delStatus.mutateAsync({ id: r.target_id }),
      message: () => delMessage.mutateAsync({ reportId: r.id }),
    }
    try {
      await map[r.target_type]()
      toast.success('Contenu supprimé, signalement résolu.')
    } catch (err) {
      toast.error(friendlyError(err, 'Suppression impossible.'))
    }
  }

  const showMessage = async () => {
    const ok = await confirm({
      title: 'Lire le message signalé ?',
      description:
        'Seul ce message s’affiche, sans le reste de la conversation. Ta lecture est inscrite au journal.',
      confirmLabel: 'Lire le message',
      destructive: false,
    })
    if (!ok) return
    try {
      setMessage(await readMessage.mutateAsync(r.id))
    } catch (err) {
      toast.error(friendlyError(err, 'Lecture impossible.'))
    }
  }

  return (
    <li className="rounded-[16px] border border-border bg-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Tag tone={st?.tone}>{st?.label}</Tag>
        <Tag>{TARGET_LABEL[r.target_type]}</Tag>
        {r.same_target_count > 1 && <Tag tone="ember">{r.same_target_count} signalements sur ce contenu</Tag>}
        {!exists && <Tag>Contenu déjà supprimé</Tag>}
        <span className="ml-auto text-xs text-muted-foreground-2" title={fmtDateTime(r.created_at)}>
          {fmtAgo(r.created_at)}
        </span>
      </div>

      <p className="mt-2.5 text-[15px] font-semibold">{r.reason}</p>
      {r.details && <p className="mt-0.5 max-w-[70ch] text-sm text-muted-foreground">{r.details}</p>}

      {/* Aperçu */}
      {exists && <Preview r={r} message={message} />}

      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          Signalé par
          {r.reporter ? (
            <Link to={`/admin/users/${r.reporter.id}`} className="inline-flex items-center gap-1 font-medium text-foreground hover:text-primary">
              <UserAvatar profile={r.reporter} className="size-5" /> @{r.reporter.username}
            </Link>
          ) : (
            'un compte supprimé'
          )}
        </span>
        {owner && (
          <span className="inline-flex items-center gap-1.5">
            Auteur
            <Link to={`/admin/users/${owner.id}`} className="inline-flex items-center gap-1 font-medium text-foreground hover:text-primary">
              <UserAvatar profile={owner} className="size-5" /> @{owner.username}
            </Link>
            {owner.is_banned && <Tag tone="danger">Banni</Tag>}
          </span>
        )}
        {r.handler && closed && <span>Traité par @{r.handler.username}</span>}
      </div>

      <div className="mt-3 flex flex-wrap gap-2 border-t border-border pt-3">
        {link && (
          <Button variant="outline" size="sm" asChild>
            <Link to={link}>
              <Eye /> Ouvrir
            </Link>
          </Button>
        )}
        {exists && r.target_type === 'message' && !message && (
          <Button variant="outline" size="sm" onClick={showMessage} disabled={readMessage.isPending}>
            <Lock /> Lire le message
          </Button>
        )}
        {exists && r.target_type !== 'profile' && (
          <Button variant="outline" size="sm" className="text-destructive" onClick={deleteContent}>
            <Trash2 /> Supprimer le contenu
          </Button>
        )}
        {owner && owner.role === 'user' && !owner.is_banned && (
          <Button variant="outline" size="sm" asChild>
            <Link to={`/admin/users/${owner.id}`}>
              <ShieldAlert /> Sanctionner l’auteur
            </Link>
          </Button>
        )}
        <span className="flex-1" />
        {r.status === 'open' && (
          <Button variant="ghost" size="sm" onClick={() => setStatus('in_review', 'Signalement pris en charge.')}>
            Prendre en charge
          </Button>
        )}
        {!closed ? (
          <>
            <Button variant="ghost" size="sm" onClick={() => setStatus('rejected', 'Signalement rejeté.')}>
              <X /> Rejeter
            </Button>
            <Button size="sm" onClick={() => setStatus('resolved', 'Signalement résolu.')}>
              <Check /> Marquer résolu
            </Button>
          </>
        ) : (
          <Button variant="ghost" size="sm" onClick={() => setStatus('open', 'Signalement rouvert.')}>
            Rouvrir
          </Button>
        )}
      </div>
    </li>
  )
}

function Preview({ r, message }) {
  const p = r.preview
  const box = 'mt-3 rounded-xl border border-border bg-card-2 px-3.5 py-3 text-sm'
  switch (r.target_type) {
    case 'post':
      return (
        <div className={box}>
          {p.body && <p className="line-clamp-4 whitespace-pre-wrap">{p.body}</p>}
          {p.media?.length > 0 && (
            <div className="mt-2 flex gap-2">
              {p.media.slice(0, 4).map((path) => (
                <img
                  key={path}
                  src={supabase.storage.from('post-media').getPublicUrl(path).data.publicUrl}
                  alt=""
                  className="size-16 rounded-lg object-cover"
                  loading="lazy"
                />
              ))}
            </div>
          )}
        </div>
      )
    case 'comment':
      return <p className={`${box} whitespace-pre-wrap`}>{p.body}</p>
    case 'collection':
      return (
        <p className={box}>
          Cours « {p.title} » ({p.visibility === 'public' ? 'public' : 'privé'})
        </p>
      )
    case 'resource':
      return <p className={box}>Fichier « {p.name} »</p>
    case 'profile':
      return (
        <div className={`${box} flex items-center gap-3`}>
          <UserAvatar profile={p} className="size-10" />
          <div className="min-w-0">
            <p className="font-medium">{p.full_name || p.username}</p>
            {p.bio && <p className="line-clamp-2 text-muted-foreground">{p.bio}</p>}
          </div>
        </div>
      )
    case 'status':
      return (
        <div className={`${box} flex items-center gap-3`}>
          {p.media_path && (
            <img
              src={supabase.storage.from('status-media').getPublicUrl(p.media_path).data.publicUrl}
              alt=""
              className="h-20 w-14 rounded-lg object-cover"
            />
          )}
          <p>{p.caption || <em className="text-muted-foreground">Sans légende</em>}</p>
        </div>
      )
    case 'message':
      return message ? (
        <div className={box}>
          <p className="mb-1 text-xs text-muted-foreground">
            Message de @{message.sender?.username}, {fmtDateTime(message.created_at)}
          </p>
          <p className="whitespace-pre-wrap">{message.body || <em>(pièce jointe seule)</em>}</p>
        </div>
      ) : (
        <p className={`${box} flex items-center gap-2 text-muted-foreground`}>
          <Lock className="size-4" /> Message privé : contenu masqué tant que tu ne l’ouvres pas.
        </p>
      )
    default:
      return null
  }
}
