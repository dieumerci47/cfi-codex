import { Link } from 'react-router-dom'
import { format } from 'date-fns'
import { fr } from 'date-fns/locale'
import {
  ArrowDownRight,
  ArrowUpRight,
  BadgeCheck,
  BellRing,
  BookOpen,
  FileText,
  Flag,
  MessageCircle,
  MessagesSquare,
  Star,
  UserPlus,
  Users,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAdminStats } from '@/lib/queries/admin'
import { usePeriod } from '@/admin/period'
import { Skeleton } from '@/components/ui/skeleton'
import { UserAvatar } from '@/components/social/UserAvatar'
import { VerifiedBadge } from '@/components/social/VerifiedBadge'
import { CountUp } from '@/components/motion'
import { Donut, Lines, Sparkline, StackedBars } from '@/admin/components/charts'
import {
  ErrorState,
  Panel,
} from '@/admin/components/ui'
import { delta, fmtBytes, fmtInt } from '@/admin/lib/format'

export default function DashboardPage() {
  const { from, to } = usePeriod()
  const { data: s, isLoading, error, refetch, isFetching } = useAdminStats(from, to)

  if (error) return <ErrorState error={error} onRetry={refetch} />
  if (isLoading || !s) return <DashboardSkeleton />

  const series = s.series ?? []
  const labels = series.map((d) => format(new Date(d.day), 'd MMM', { locale: fr }))
  const col = (k) => series.map((d) => Number(d[k] ?? 0))

  const kpis = [
    {
      label: 'Membres inscrits',
      icon: Users,
      value: s.users_total,
      sub: `+${fmtInt(s.users_new)} sur la période`,
      d: delta(s.users_new, s.users_new_prev),
      spark: col('signups'),
    },
    {
      label: 'Membres actifs',
      icon: UserPlus,
      value: s.active_users,
      sub: 'ont publié, déposé ou écrit',
      d: delta(s.active_users, s.active_users_prev),
      spark: col('active'),
    },
    {
      label: 'Cours',
      icon: BookOpen,
      value: s.collections_total,
      sub: `+${fmtInt(s.collections_new)} créés`,
      d: delta(s.collections_new, s.collections_new_prev),
      spark: col('collections'),
    },
    {
      label: 'Fichiers',
      icon: FileText,
      value: s.files_total,
      sub: `${fmtBytes(s.files_bytes)} stockés`,
      d: delta(s.files_new, s.files_new_prev),
      spark: col('files'),
    },
    {
      label: 'Publications',
      icon: MessagesSquare,
      value: s.posts_total,
      sub: `+${fmtInt(s.posts_new)} sur la période`,
      d: delta(s.posts_new, s.posts_new_prev),
      spark: col('posts'),
    },
    {
      label: 'Messages échangés',
      icon: MessageCircle,
      value: s.messages_period,
      sub: 'sur la période',
      d: delta(s.messages_period, s.messages_prev),
      spark: col('messages'),
    },
    {
      label: 'Comptes certifiés',
      icon: BadgeCheck,
      value: s.verified_rate,
      suffix: ' %',
      sub: `${fmtInt(s.verified_count)} membres certifiés`,
    },
    {
      label: 'Notifications push',
      icon: BellRing,
      value: s.push_active,
      sub: 'membres abonnés sur au moins un appareil',
    },
  ]

  return (
    <div className={cn('space-y-5 transition-opacity', isFetching && 'opacity-70')}>
      {s.reports_open > 0 && (
        <Link
          to="/admin/reports"
          className="flex items-center gap-3 rounded-[16px] border border-ember/40 bg-ember/8 px-4 py-3 text-sm transition-colors hover:bg-ember/12"
        >
          <Flag className="size-4 shrink-0 text-ember" />
          <span className="flex-1">
            <strong className="font-semibold">{fmtInt(s.reports_open)}</strong>{' '}
            {s.reports_open > 1 ? 'signalements attendent' : 'signalement attend'} une décision.
          </span>
          <span className="font-semibold text-ember">Traiter</span>
        </Link>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((k) => (
          <KpiCard key={k.label} {...k} />
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Panel title="Activité par jour" className="xl:col-span-2" aside={<Legend items={[['Fichiers', 'chart-1'], ['Notes', 'chart-3'], ['Publications', 'chart-2']]} />}>
          <div className="h-64">
            <StackedBars
              labels={labels}
              datasets={[
                { label: 'Fichiers', data: col('files'), colorKey: 'chart-1' },
                { label: 'Notes', data: col('notes'), colorKey: 'chart-3' },
                { label: 'Publications', data: col('posts'), colorKey: 'chart-2' },
              ]}
            />
          </div>
        </Panel>
        <Panel title="Membres par promo">
          {s.by_promo.length ? (
            <Donut
              items={s.by_promo.map((p) => ({ label: p.promo, value: Number(p.count) }))}
              centerLabel="membres"
            />
          ) : (
            <p className="py-10 text-center text-sm text-muted-foreground">Aucun membre.</p>
          )}
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Panel title="Inscriptions et membres actifs" className="xl:col-span-2" aside={<Legend items={[['Actifs', 'primary'], ['Inscriptions', 'ember']]} />}>
          <div className="h-64">
            <Lines
              labels={labels}
              datasets={[
                { label: 'Actifs', data: col('active'), colorKey: 'primary' },
                { label: 'Inscriptions', data: col('signups'), colorKey: 'ember' },
              ]}
            />
          </div>
        </Panel>
        <Panel title="Cours par matière">
          {s.by_subject.length ? (
            <Donut
              items={s.by_subject.map((x) => ({
                label: x.code ? `${x.subject} (${x.code})` : x.subject,
                value: Number(x.count),
                color: x.color || undefined,
              }))}
              centerLabel="cours"
            />
          ) : (
            <p className="py-10 text-center text-sm text-muted-foreground">Aucun cours.</p>
          )}
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Panel title="Cours les plus étoilés">
          <TopList
            items={s.top_collections}
            empty="Pas encore d’étoiles."
            render={(c) => (
              <Link to={`/admin/collections/${c.id}`} className="flex items-center gap-3">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{c.title}</span>
                  <span className="block truncate text-xs text-muted-foreground-2">
                    @{c.owner_username}, {fmtInt(c.files)} fichiers
                  </span>
                </span>
                <span className="inline-flex items-center gap-1 text-sm font-semibold text-ember tabular-nums">
                  <Star className="size-3.5 fill-current" /> {fmtInt(c.stars)}
                </span>
              </Link>
            )}
          />
        </Panel>
        <Panel title="Membres les plus contributeurs">
          <TopList
            items={s.top_contributors}
            empty="Personne n’a encore contribué."
            render={(u) => (
              <Link to={`/admin/users/${u.id}`} className="flex items-center gap-3">
                <UserAvatar profile={u} className="size-8" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1 truncate text-sm font-medium">
                    <span className="truncate">{u.full_name || u.username}</span>
                    <VerifiedBadge verified={u.is_verified} className="size-3.5" />
                  </span>
                  <span className="block text-xs text-muted-foreground-2">
                    {fmtInt(u.files)} fichiers, {fmtInt(u.posts)} publications
                  </span>
                </span>
                <span className="text-sm font-semibold tabular-nums">{fmtInt(u.score)}</span>
              </Link>
            )}
          />
        </Panel>
        <Panel title="Matières les plus fournies">
          <TopList
            items={s.top_subjects}
            empty="Aucun fichier classé par matière."
            render={(x, i, max) => (
              <div>
                <div className="mb-1 flex items-center justify-between gap-2 text-sm">
                  <span className="truncate font-medium">{x.name}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {fmtInt(x.files)} fichiers
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-secondary">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${max ? (x.files / max) * 100 : 0}%`, background: x.color || undefined }}
                  />
                </div>
              </div>
            )}
          />
        </Panel>
      </div>
    </div>
  )
}

function KpiCard({ label, icon: Icon, value, suffix, sub, d, spark }) {
  const up = d != null && d > 0
  const down = d != null && d < 0
  return (
    <div className="relative overflow-hidden rounded-[16px] border border-border bg-card px-5 pt-4 pb-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[13px] font-medium text-muted-foreground">{label}</p>
        <Icon className="size-4 text-muted-foreground-2" aria-hidden="true" />
      </div>
      <p className="mt-2 text-[30px] leading-none font-bold tracking-tight tabular-nums">
        {typeof value === 'number' && Number.isInteger(value) ? (
          <CountUp value={value} />
        ) : (
          String(value ?? 0).replace('.', ',')
        )}
        {suffix && <span className="text-lg font-semibold text-muted-foreground">{suffix}</span>}
      </p>
      <div className="relative z-10 mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
        {d !== undefined && (
          <span
            className={cn(
              'inline-flex items-center gap-0.5 font-semibold tabular-nums',
              up && 'text-primary',
              down && 'text-ember',
              !up && !down && 'text-muted-foreground',
            )}
          >
            {up && <ArrowUpRight className="size-3.5" />}
            {down && <ArrowDownRight className="size-3.5" />}
            {d == null ? 'nouveau' : `${d > 0 ? '+' : ''}${Math.round(d)} %`}
          </span>
        )}
        <span className="text-muted-foreground-2">
          {d !== undefined ? 'vs période précédente' : sub}
        </span>
      </div>
      {d !== undefined && <p className="mt-0.5 text-xs text-muted-foreground-2">{sub}</p>}
      {spark && spark.some((v) => v > 0) && (
        <Sparkline data={spark} className="pointer-events-none absolute right-0 bottom-0 left-0 h-12 opacity-80" />
      )}
    </div>
  )
}

function Legend({ items }) {
  return (
    <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
      {items.map(([label, key]) => (
        <span key={label} className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full" style={{ background: `var(--${key})` }} />
          {label}
        </span>
      ))}
    </div>
  )
}

function TopList({ items, render, empty }) {
  if (!items?.length) return <p className="py-6 text-sm text-muted-foreground">{empty}</p>
  const max = Math.max(...items.map((x) => Number(x.files ?? x.score ?? 0)))
  return (
    <ol className="space-y-3">
      {items.map((x, i) => (
        <li key={x.id} className="rounded-lg">
          {render(x, i, max)}
        </li>
      ))}
    </ol>
  )
}

function DashboardSkeleton() {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="h-[132px] rounded-[16px]" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Skeleton className="h-80 rounded-[18px] xl:col-span-2" />
        <Skeleton className="h-80 rounded-[18px]" />
      </div>
    </div>
  )
}
