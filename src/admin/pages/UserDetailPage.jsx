import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import {
  ArrowLeft,
  BadgeCheck,
  Ban,
  ExternalLink,
  Lock,
  LogOut,
  Pencil,
  ShieldCheck,
  ShieldOff,
  Trash2,
  Undo2,
} from 'lucide-react'
import { friendlyError } from '@/lib/errors'
import { useActivityHeatmap } from '@/lib/queries/profile'
import { useAdminUpdateProfile, useAdminUser } from '@/lib/queries/admin'
import { UserAvatar } from '@/components/social/UserAvatar'
import { VerifiedBadge } from '@/components/social/VerifiedBadge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useUserActions } from '@/admin/components/userActions'
import {
  ErrorState,
  Meta,
  Panel,
  RoleTag,
  RowsSkeleton,
  Tag,
} from '@/admin/components/ui'
import { fmtAgo, fmtDate, fmtDateTime, fmtInt, REPORT_STATUS, TARGET_LABEL } from '@/admin/lib/format'

export default function UserDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { data, isLoading, error, refetch } = useAdminUser(id)
  const { actions, banDialog } = useUserActions({
    afterDelete: () => navigate('/admin/users'),
  })
  const [editing, setEditing] = useState(false)

  if (error) return <ErrorState error={error} onRetry={refetch} />
  if (isLoading || !data) return <RowsSkeleton rows={6} />

  const u = data.profile
  const c = data.counts
  const mod = actions.canModerate(u)

  return (
    <div className="space-y-5">
      <Link
        to="/admin/users"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Tous les membres
      </Link>

      {/* En-tête */}
      <section className="rounded-[18px] border border-border bg-card p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <UserAvatar profile={u} className="size-16" />
          <div className="min-w-0 flex-1">
            <h1 className="flex flex-wrap items-center gap-2 font-display text-2xl font-semibold tracking-tight">
              {u.full_name || u.username || 'Sans nom'}
              <VerifiedBadge verified={u.is_verified} className="size-5" />
              <RoleTag role={u.role} />
              {u.is_banned && <Tag tone="danger">Banni</Tag>}
            </h1>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {u.username ? `@${u.username}` : 'Inscription inachevée'} — {u.email}
            </p>
            {u.bio && <p className="mt-2 max-w-[62ch] text-sm text-foreground-soft">{u.bio}</p>}
            {u.is_banned && (
              <p className="mt-3 rounded-xl border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm">
                Banni le {fmtDate(u.banned_at)} : {u.banned_reason}
              </p>
            )}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {u.username && (
            <Button variant="outline" size="sm" asChild>
              <Link to={`/app/u/${u.username}`}>
                <ExternalLink /> Profil public
              </Link>
            </Button>
          )}
          {mod && (
            <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
              <Pencil /> Modifier le profil
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={() => actions.toggleVerified(u)}>
            <BadgeCheck /> {u.is_verified ? 'Retirer la certification' : 'Certifier'}
          </Button>
          {actions.isSuper && mod && (
            <Button variant="outline" size="sm" onClick={() => actions.toggleAdmin(u)}>
              {u.role === 'admin' ? <ShieldOff /> : <ShieldCheck />}
              {u.role === 'admin' ? 'Retirer le rôle admin' : 'Nommer admin'}
            </Button>
          )}
          {mod && (
            <>
              <Button variant="outline" size="sm" onClick={() => actions.revoke(u)}>
                <LogOut /> Déconnecter partout
              </Button>
              {u.is_banned ? (
                <Button variant="outline" size="sm" onClick={() => actions.unban(u)}>
                  <Undo2 /> Réactiver
                </Button>
              ) : (
                <Button variant="outline" size="sm" className="text-destructive" onClick={() => actions.openBan(u)}>
                  <Ban /> Bannir
                </Button>
              )}
              <Button variant="destructive" size="sm" onClick={() => actions.remove(u)}>
                <Trash2 /> Supprimer
              </Button>
            </>
          )}
          {!mod && u.role !== 'user' && (
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Lock className="size-3.5" /> Compte administrateur : actions réservées au super-admin.
            </p>
          )}
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          ['Cours', c.collections],
          ['Fichiers', c.files],
          ['Publications', c.posts],
          ['Commentaires', c.comments],
          ['Abonnés', c.followers],
          ['Abonnements', c.following],
        ].map(([l, v]) => (
          <div key={l} className="rounded-[14px] border border-border bg-card px-4 py-3">
            <p className="text-xs text-muted-foreground">{l}</p>
            <p className="mt-1 text-xl font-bold tabular-nums">{fmtInt(v)}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Panel title="Activité sur 26 semaines">
            <Heatmap userId={u.id} />
          </Panel>

          <Panel title={`Cours (${data.collections.length})`}>
            {data.collections.length === 0 ? (
              <p className="text-sm text-muted-foreground">Aucun cours.</p>
            ) : (
              <ul className="divide-y divide-border">
                {data.collections.map((col) => (
                  <li key={col.id}>
                    <Link
                      to={`/admin/collections/${col.id}`}
                      className="flex items-center gap-3 py-2.5 text-sm hover:text-primary"
                    >
                      <span className="min-w-0 flex-1 truncate font-medium">{col.title}</span>
                      {col.is_featured && <Tag tone="ember">En avant</Tag>}
                      <Tag>{col.visibility === 'public' ? 'Public' : 'Privé'}</Tag>
                      <span className="w-20 text-right text-xs text-muted-foreground tabular-nums">
                        {fmtInt(col.files)} fichiers
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Dernières publications">
            {data.posts.length === 0 ? (
              <p className="text-sm text-muted-foreground">Aucune publication.</p>
            ) : (
              <ul className="divide-y divide-border">
                {data.posts.map((p) => (
                  <li key={p.id} className="py-2.5 text-sm">
                    <p className="line-clamp-2 text-foreground-soft">{p.body || <em>(média seul)</em>}</p>
                    <p className="mt-1 text-xs text-muted-foreground-2">
                      {fmtDateTime(p.created_at)} — {fmtInt(p.like_count)} j’aime, {fmtInt(p.comment_count)} commentaires
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <div className="space-y-4">
          <Panel title="Compte">
            <dl className="divide-y divide-border">
              <Meta label="Inscrit le">{fmtDate(u.created_at)}</Meta>
              <Meta label="Dernière connexion">{fmtAgo(u.last_sign_in_at)}</Meta>
              <Meta label="Email confirmé">{u.email_confirmed_at ? fmtDate(u.email_confirmed_at) : 'Non'}</Meta>
              <Meta label="Promo">{u.promo || '—'}</Meta>
              <Meta label="Appareils push">{fmtInt(c.push_devices)}</Meta>
            </dl>
          </Panel>

          <Panel title={`Signalements le concernant (${data.reports.length})`}>
            {data.reports.length === 0 ? (
              <p className="text-sm text-muted-foreground">Aucun signalement.</p>
            ) : (
              <ul className="space-y-2">
                {data.reports.map((r) => (
                  <li key={r.id} className="flex items-center gap-2 text-sm">
                    <span className="min-w-0 flex-1 truncate">
                      {TARGET_LABEL[r.target_type]} : {r.reason}
                    </span>
                    <Tag tone={REPORT_STATUS[r.status]?.tone}>{REPORT_STATUS[r.status]?.label}</Tag>
                  </li>
                ))}
                <li>
                  <Link to="/admin/reports" className="text-sm font-medium text-primary">
                    Ouvrir la file des signalements
                  </Link>
                </li>
              </ul>
            )}
          </Panel>

          <Panel title="Abonnés et abonnements">
            <PeopleStrip label="Abonnés" people={data.followers} />
            <PeopleStrip label="Abonnements" people={data.following} />
          </Panel>
        </div>
      </div>

      {banDialog}
      <EditProfileDialog open={editing} onOpenChange={setEditing} user={u} />
    </div>
  )
}

function PeopleStrip({ label, people }) {
  return (
    <div className="mb-3 last:mb-0">
      <p className="mb-1.5 text-xs text-muted-foreground">{label}</p>
      {people.length === 0 ? (
        <p className="text-sm text-muted-foreground-2">Personne.</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {people.map((p) => (
            <Link key={p.id} to={`/admin/users/${p.id}`} title={p.full_name || p.username}>
              <UserAvatar profile={p} className="size-8" />
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}

function Heatmap({ userId }) {
  const { data: map } = useActivityHeatmap(userId)
  const weeks = 26
  const today = new Date()
  const cells = []
  let total = 0
  for (let i = weeks * 7 - 1; i >= 0; i--) {
    const d = new Date(today)
    d.setDate(today.getDate() - i)
    const key = d.toISOString().slice(0, 10)
    const count = map?.get(key) ?? 0
    total += count
    cells.push({ key, count })
  }
  const op = [0, 0.3, 0.5, 0.75, 1]
  const level = (n) => (n === 0 ? 0 : n < 2 ? 1 : n < 4 ? 2 : n < 6 ? 3 : 4)
  return (
    <div>
      <div className="grid grid-flow-col grid-rows-7 gap-[3px] overflow-x-auto" style={{ gridAutoColumns: '11px' }}>
        {cells.map((c) => {
          const l = level(c.count)
          return (
            <span
              key={c.key}
              title={`${c.key} : ${c.count}`}
              className="size-[11px] rounded-[2px]"
              style={{
                background:
                  l === 0 ? 'var(--card-2)' : `color-mix(in srgb, var(--primary) ${op[l] * 100}%, var(--card-2))`,
              }}
            />
          )
        })}
      </div>
      <p className="mt-2 text-xs text-muted-foreground-2">
        {fmtInt(total)} contribution{total > 1 ? 's' : ''} (fichiers et publications)
      </p>
    </div>
  )
}

function EditProfileDialog({ open, onOpenChange, user }) {
  const update = useAdminUpdateProfile()
  const [form, setForm] = useState(null)
  const f = form ?? {
    full_name: user.full_name ?? '',
    promo: user.promo ?? '',
    bio: user.bio ?? '',
    remove_avatar: false,
  }
  const set = (k) => (e) =>
    setForm({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })

  const save = async () => {
    try {
      await update.mutateAsync({ id: user.id, ...f })
      toast.success('Profil modifié.')
      onOpenChange(false)
      setForm(null)
    } catch (err) {
      toast.error(friendlyError(err, 'Modification impossible.'))
    }
  }

  const input =
    'mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50'

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o)
        if (!o) setForm(null)
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Modifier le profil</DialogTitle>
          <DialogDescription>
            Corrige un nom, une promo ou une bio inappropriés. Le pseudo ne change pas.
          </DialogDescription>
        </DialogHeader>
        <label className="text-sm font-medium">
          Nom affiché
          <input className={input} value={f.full_name} onChange={set('full_name')} maxLength={80} />
        </label>
        <label className="text-sm font-medium">
          Promo
          <input className={input} value={f.promo} onChange={set('promo')} maxLength={40} />
        </label>
        <label className="text-sm font-medium">
          Bio
          <textarea className={`${input} resize-none`} rows={3} value={f.bio} onChange={set('bio')} maxLength={300} />
        </label>
        {user.avatar_url && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={f.remove_avatar} onChange={set('remove_avatar')} className="size-4 accent-[var(--primary)]" />
            Retirer la photo de profil
          </label>
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Annuler
          </Button>
          <Button onClick={save} disabled={update.isPending}>
            Enregistrer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
