import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, ScrollText } from 'lucide-react'
import { useAdminList, useAuditLog } from '@/lib/queries/admin'
import { UserAvatar } from '@/components/social/UserAvatar'
import { cn } from '@/lib/utils'
import {
  EmptyState,
  ErrorState,
  PageHeader,
  Pagination,
  Pills,
  RowsSkeleton,
  Select,
} from '@/admin/components/ui'
import { fmtDateTime, fmtInt } from '@/admin/lib/format'

const LIMIT = 50

/** Libellés lisibles des actions journalisées. */
const ACTIONS = {
  'user.verify': 'a certifié un compte',
  'user.unverify': 'a retiré une certification',
  'user.set_role': 'a changé un rôle',
  'user.ban': 'a banni un compte',
  'user.unban': 'a réactivé un compte',
  'user.revoke_sessions': 'a déconnecté un compte',
  'user.edit': 'a modifié un profil',
  'user.delete': 'a supprimé un compte',
  'collection.visibility': 'a changé la visibilité d’un cours',
  'collection.feature': 'a mis un cours en avant',
  'collection.unfeature': 'a retiré un cours de la mise en avant',
  'collection.edit': 'a modifié un cours',
  'collection.delete': 'a supprimé un cours',
  'resource.delete': 'a supprimé un fichier',
  'post.delete': 'a supprimé une publication',
  'comment.delete': 'a supprimé un commentaire',
  'status.delete': 'a supprimé un statut',
  'message.delete': 'a supprimé un message signalé',
  'report.read_message': 'a lu un message signalé',
  'report.open': 'a rouvert un signalement',
  'report.in_review': 'a pris en charge un signalement',
  'report.resolved': 'a résolu un signalement',
  'report.rejected': 'a rejeté un signalement',
  'subject.create': 'a créé une matière',
  'subject.edit': 'a modifié une matière',
  'subject.delete': 'a supprimé une matière',
  'announcement.send': 'a envoyé une annonce',
  'settings.update': 'a modifié un paramètre',
  'feedback.new': 'a remis un avis en « nouveau »',
  'feedback.read': 'a lu un avis',
  'feedback.done': 'a traité un avis',
  'feedback.delete': 'a supprimé un avis',
}

const FAMILIES = [
  { value: '', label: 'Tout' },
  { value: 'user.', label: 'Comptes' },
  { value: 'collection.', label: 'Cours' },
  { value: 'resource.', label: 'Fichiers' },
  { value: 'post.', label: 'Publications' },
  { value: 'comment.', label: 'Commentaires' },
  { value: 'status.', label: 'Statuts' },
  { value: 'report.', label: 'Signalements' },
  { value: 'subject.', label: 'Matières' },
  { value: 'announcement.', label: 'Annonces' },
  { value: 'feedback.', label: 'Avis' },
  { value: 'settings.', label: 'Paramètres' },
]

const PERIODS = [
  { value: '', label: 'Depuis toujours' },
  { value: '1', label: '24 dernières heures' },
  { value: '7', label: '7 derniers jours' },
  { value: '30', label: '30 derniers jours' },
]

function targetHref(row) {
  if (!row.target_id) return null
  switch (row.target_type) {
    case 'profile':
      return row.action === 'user.delete' ? null : `/admin/users/${row.target_id}`
    case 'collection':
      return row.action === 'collection.delete' ? null : `/admin/collections/${row.target_id}`
    default:
      return null
  }
}

function summary(row) {
  const m = row.metadata ?? {}
  if (m.username) return `@${m.username}`
  if (m.title) return `« ${m.title} »`
  if (m.name) return `« ${m.name} »`
  if (m.key) return m.key
  if (m.reason) return m.reason
  return null
}

export default function AuditPage() {
  const [family, setFamily] = useState('')
  const [adminId, setAdminId] = useState('')
  const [period, setPeriod] = useState('')
  const [from, setFrom] = useState(null)
  const [offset, setOffset] = useState(0)
  const { data: admins } = useAdminList()
  const { data, isLoading, error, refetch } = useAuditLog({
    action: family,
    adminId: adminId || null,
    from,
    limit: LIMIT,
    offset,
  })

  return (
    <>
      <PageHeader
        title="Journal"
        description="Chaque action d’administration, dans l’ordre. Ce journal ne peut pas être modifié."
      />
      <div className="mb-4 flex flex-col gap-3">
        <div className="flex flex-col gap-2 sm:flex-row">
          <Select
            label="Administrateur"
            value={adminId}
            onChange={(v) => {
              setAdminId(v)
              setOffset(0)
            }}
            options={[
              { value: '', label: 'Tous les administrateurs' },
              ...(admins ?? []).map((a) => ({ value: a.id, label: `@${a.username}` })),
            ]}
          />
          <Select
            label="Période"
            value={period}
            onChange={(v) => {
              setPeriod(v)
              setFrom(v ? new Date(Date.now() - Number(v) * 86_400_000).toISOString() : null)
              setOffset(0)
            }}
            options={PERIODS}
          />
        </div>
        <Pills
          label="Type d’action"
          value={family}
          onChange={(v) => {
            setFamily(v)
            setOffset(0)
          }}
          options={FAMILIES}
        />
      </div>

      {error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : isLoading ? (
        <RowsSkeleton />
      ) : !data?.rows.length ? (
        <EmptyState icon={ScrollText} title="Aucune action enregistrée">
          Les actions de modération apparaîtront ici dès la première.
        </EmptyState>
      ) : (
        <>
          <p className="mb-2 text-xs text-muted-foreground">{fmtInt(data.total)} actions</p>
          <ol className="overflow-hidden rounded-[18px] border border-border bg-card">
            {data.rows.map((row) => (
              <AuditRow key={row.id} row={row} />
            ))}
          </ol>
          <Pagination offset={offset} limit={LIMIT} total={data.total} onChange={setOffset} />
        </>
      )}
    </>
  )
}

function AuditRow({ row }) {
  const [open, setOpen] = useState(false)
  const href = targetHref(row)
  const s = summary(row)
  const hasMeta = row.metadata && Object.keys(row.metadata).length > 0
  const danger = /delete|ban$/.test(row.action)
  return (
    <li className="border-b border-border last:border-0">
      <div className="flex items-start gap-3 px-4 py-3">
        <UserAvatar profile={row.admin} className="mt-0.5 size-8" />
        <div className="min-w-0 flex-1 text-sm">
          <p>
            <span className="font-semibold">@{row.admin?.username ?? 'admin supprimé'}</span>{' '}
            <span className={cn(danger && 'text-destructive')}>{ACTIONS[row.action] ?? row.action}</span>
            {s && (
              <>
                {' '}
                {href ? (
                  <Link to={href} className="font-medium text-primary">
                    {s}
                  </Link>
                ) : (
                  <span className="font-medium">{s}</span>
                )}
              </>
            )}
          </p>
          <p className="mt-0.5 font-meta text-[11px] text-muted-foreground-2">
            {fmtDateTime(row.created_at)} — {row.action}
          </p>
          {open && (
            <pre className="mt-2 overflow-x-auto rounded-lg bg-card-2 p-3 font-meta text-[11px] leading-relaxed text-muted-foreground">
              {JSON.stringify(row.metadata, null, 2)}
            </pre>
          )}
        </div>
        {hasMeta && (
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-label="Détails"
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary"
          >
            <ChevronDown className={cn('size-4 transition-transform', open && 'rotate-180')} />
          </button>
        )}
      </div>
    </li>
  )
}
