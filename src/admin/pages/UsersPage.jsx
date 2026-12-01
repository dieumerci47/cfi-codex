import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Users } from 'lucide-react'
import { useAdminUsers, usePromos } from '@/lib/queries/admin'
import { UserAvatar } from '@/components/social/UserAvatar'
import { VerifiedBadge } from '@/components/social/VerifiedBadge'
import { UserRowMenu, useUserActions } from '@/admin/components/userActions'
import {
  EmptyState,
  ErrorState,
  PageHeader,
  Pagination,
  Pills,
  RoleTag,
  RowsSkeleton,
  SearchField,
  Select,
  Tag,
} from '@/admin/components/ui'
import { fmtAgo, fmtDate, fmtInt } from '@/admin/lib/format'

const LIMIT = 25

const STATE = [
  { value: '', label: 'Tous' },
  { value: 'verified', label: 'Certifiés' },
  { value: 'unverified', label: 'Non certifiés' },
  { value: 'banned', label: 'Bannis' },
  { value: 'admins', label: 'Admins' },
]

const SORTS = [
  { value: 'recent', label: 'Inscription récente' },
  { value: 'oldest', label: 'Inscription ancienne' },
  { value: 'followers', label: 'Plus d’abonnés' },
  { value: 'activity', label: 'Plus actifs' },
  { value: 'name', label: 'Nom (A→Z)' },
]

export default function UsersPage() {
  const [search, setSearch] = useState('')
  const [state, setState] = useState('')
  const [promo, setPromo] = useState('')
  const [sort, setSort] = useState('recent')
  const [offset, setOffset] = useState(0)
  const { data: promos } = usePromos()
  const { actions, banDialog } = useUserActions()

  const params = {
    search,
    promo,
    sort,
    offset,
    limit: LIMIT,
    verified: state === 'verified' ? true : state === 'unverified' ? false : null,
    banned: state === 'banned' ? true : null,
    role: state === 'admins' ? 'admin' : null,
  }
  const { data, isLoading, error, refetch } = useAdminUsers(params)
  const rows = data ?? []
  const total = rows[0]?.total_count ?? 0
  const reset = (fn) => (v) => {
    fn(v)
    setOffset(0)
  }

  return (
    <>
      <PageHeader
        title="Membres"
        description="Cherche un compte, certifie-le, suspends-le ou supprime-le. Chaque action est inscrite au journal."
      />

      <div className="mb-4 flex flex-col gap-3">
        <div className="flex flex-col gap-2 sm:flex-row">
          <SearchField
            value={search}
            onChange={reset(setSearch)}
            placeholder="Pseudo, nom ou email"
            className="flex-1"
          />
          <Select
            label="Promo"
            value={promo}
            onChange={reset(setPromo)}
            options={[
              { value: '', label: 'Toutes les promos' },
              ...(promos ?? []).map((p) => ({ value: p.promo, label: `${p.promo} (${p.count})` })),
            ]}
          />
          <Select label="Trier" value={sort} onChange={reset(setSort)} options={SORTS} />
        </div>
        <Pills label="État du compte" value={state} onChange={reset(setState)} options={STATE} />
      </div>

      {error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : isLoading ? (
        <RowsSkeleton />
      ) : rows.length === 0 ? (
        <EmptyState icon={Users} title="Aucun membre ne correspond">
          Essaie un autre pseudo ou retire un filtre.
        </EmptyState>
      ) : (
        <>
          {/* Tableau (≥ md) */}
          <div className="hidden overflow-hidden rounded-[18px] border border-border bg-card md:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left font-meta text-[11px] text-muted-foreground-2">
                  <th className="px-4 py-3 font-medium">Membre</th>
                  <th className="px-3 py-3 font-medium">Promo</th>
                  <th className="px-3 py-3 text-right font-medium">Cours</th>
                  <th className="px-3 py-3 text-right font-medium">Posts</th>
                  <th className="hidden px-3 py-3 font-medium lg:table-cell">Inscrit</th>
                  <th className="hidden px-3 py-3 font-medium xl:table-cell">Dernière connexion</th>
                  <th className="px-3 py-3 font-medium">État</th>
                  <th className="w-12 px-2 py-3" />
                </tr>
              </thead>
              <tbody>
                {rows.map((u) => (
                  <tr key={u.id} className="border-b border-border last:border-0 hover:bg-card-2">
                    <td className="px-4 py-2.5">
                      <Link to={`/admin/users/${u.id}`} className="flex items-center gap-3">
                        <UserAvatar profile={u} className="size-9" />
                        <span className="min-w-0">
                          <span className="flex items-center gap-1 font-medium">
                            <span className="truncate">{u.full_name || u.username || 'Sans nom'}</span>
                            <VerifiedBadge verified={u.is_verified} className="size-3.5" />
                          </span>
                          <span className="block truncate text-xs text-muted-foreground-2">
                            {u.username ? `@${u.username}` : 'inscription inachevée'} — {u.email}
                          </span>
                        </span>
                      </Link>
                    </td>
                    <td className="px-3 py-2.5 text-muted-foreground">{u.promo || '—'}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{fmtInt(u.collections_count)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{fmtInt(u.posts_count)}</td>
                    <td className="hidden px-3 py-2.5 text-muted-foreground lg:table-cell">{fmtDate(u.created_at)}</td>
                    <td className="hidden px-3 py-2.5 text-muted-foreground xl:table-cell">{fmtAgo(u.last_sign_in_at)}</td>
                    <td className="px-3 py-2.5">
                      <UserState u={u} />
                    </td>
                    <td className="px-2 py-2.5 text-right">
                      <UserRowMenu user={u} actions={actions} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Cartes (mobile) */}
          <ul className="space-y-2 md:hidden">
            {rows.map((u) => (
              <li key={u.id} className="flex items-center gap-3 rounded-[16px] border border-border bg-card p-3">
                <Link to={`/admin/users/${u.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                  <UserAvatar profile={u} className="size-10" />
                  <span className="min-w-0">
                    <span className="flex items-center gap-1 text-sm font-medium">
                      <span className="truncate">{u.full_name || u.username || 'Sans nom'}</span>
                      <VerifiedBadge verified={u.is_verified} className="size-3.5" />
                    </span>
                    <span className="block truncate text-xs text-muted-foreground-2">
                      {u.username ? `@${u.username}` : u.email}
                    </span>
                    <span className="mt-1 flex flex-wrap gap-1">
                      <UserState u={u} />
                    </span>
                  </span>
                </Link>
                <UserRowMenu user={u} actions={actions} />
              </li>
            ))}
          </ul>

          <Pagination offset={offset} limit={LIMIT} total={total} onChange={setOffset} />
        </>
      )}
      {banDialog}
    </>
  )
}

function UserState({ u }) {
  return (
    <span className="flex flex-wrap gap-1">
      {u.is_banned && <Tag tone="danger">Banni</Tag>}
      <RoleTag role={u.role} />
      {!u.is_banned && u.role === 'user' && (
        <Tag>{u.username ? 'Actif' : 'En attente'}</Tag>
      )}
    </span>
  )
}
