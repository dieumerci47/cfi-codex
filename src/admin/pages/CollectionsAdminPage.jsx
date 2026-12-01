import { useState } from 'react'
import { Link } from 'react-router-dom'
import { BookOpen, Eye, EyeOff, MoreHorizontal, Pin, PinOff, Star, Trash2, FileText } from 'lucide-react'
import { coverColor } from '@/lib/cover'
import { useSubjects } from '@/lib/queries/collections'
import { useAdminCollections } from '@/lib/queries/admin'
import { useCollectionActions } from '@/admin/components/collectionActions'
import { UserAvatar } from '@/components/social/UserAvatar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  EmptyState,
  ErrorState,
  PageHeader,
  Pagination,
  Pills,
  RowsSkeleton,
  SearchField,
  Select,
  Tag,
} from '@/admin/components/ui'
import { fmtBytes, fmtDate, fmtInt } from '@/admin/lib/format'

const LIMIT = 24

export default function CollectionsAdminPage() {
  const [search, setSearch] = useState('')
  const [visibility, setVisibility] = useState('')
  const [featured, setFeatured] = useState('')
  const [subject, setSubject] = useState('')
  const [sort, setSort] = useState('recent')
  const [offset, setOffset] = useState(0)
  const { data: subjects } = useSubjects()
  const actions = useCollectionActions()

  const { data, isLoading, error, refetch } = useAdminCollections({
    search,
    subject,
    visibility,
    featured: featured === 'yes' ? true : null,
    sort,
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
        title="Cours"
        description="Tous les cours de l’école, publics et privés. Ouvre un cours pour parcourir ses fichiers."
      />

      <div className="mb-4 flex flex-col gap-3">
        <div className="flex flex-col gap-2 sm:flex-row">
          <SearchField value={search} onChange={reset(setSearch)} placeholder="Titre ou pseudo de l’auteur" className="flex-1" />
          <Select
            label="Matière"
            value={subject}
            onChange={reset(setSubject)}
            options={[{ value: '', label: 'Toutes les matières' }, ...(subjects ?? []).map((s) => ({ value: s.id, label: s.name }))]}
          />
          <Select
            label="Trier"
            value={sort}
            onChange={reset(setSort)}
            options={[
              { value: 'recent', label: 'Plus récents' },
              { value: 'oldest', label: 'Plus anciens' },
              { value: 'stars', label: 'Plus étoilés' },
              { value: 'files', label: 'Plus de fichiers' },
            ]}
          />
        </div>
        <div className="flex flex-wrap gap-3">
          <Pills
            label="Visibilité"
            value={visibility}
            onChange={reset(setVisibility)}
            options={[
              { value: '', label: 'Tous' },
              { value: 'public', label: 'Publics' },
              { value: 'private', label: 'Privés' },
            ]}
          />
          <Pills
            label="Mise en avant"
            value={featured}
            onChange={reset(setFeatured)}
            options={[
              { value: '', label: 'Tous' },
              { value: 'yes', label: 'Mis en avant' },
            ]}
          />
        </div>
      </div>

      {error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : isLoading ? (
        <RowsSkeleton />
      ) : rows.length === 0 ? (
        <EmptyState icon={BookOpen} title="Aucun cours ne correspond">
          Retire un filtre ou cherche un autre titre.
        </EmptyState>
      ) : (
        <>
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
            {rows.map((c) => (
              <li key={c.id} className="group flex overflow-hidden rounded-[16px] border border-border bg-card transition-colors hover:bg-card-2">
                <span className="w-2 shrink-0" style={{ background: coverColor(c.id) }} aria-hidden="true" />
                <div className="flex min-w-0 flex-1 flex-col gap-2 p-4">
                  <div className="flex items-start gap-2">
                    <Link to={`/admin/collections/${c.id}`} className="min-w-0 flex-1">
                      <p className="truncate font-semibold group-hover:text-primary">{c.title}</p>
                      <p className="truncate text-xs text-muted-foreground-2">
                        {c.subject_name ? `${c.subject_name}${c.subject_code ? ` (${c.subject_code})` : ''}` : 'Sans matière'}
                      </p>
                    </Link>
                    <CollectionMenu c={c} actions={actions} />
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <Tag tone={c.visibility === 'public' ? 'primary' : 'neutral'}>
                      {c.visibility === 'public' ? 'Public' : 'Privé'}
                    </Tag>
                    {c.is_featured && <Tag tone="ember">En avant</Tag>}
                  </div>
                  <div className="mt-auto flex items-center gap-2 pt-1 text-xs text-muted-foreground">
                    <UserAvatar profile={c.owner} className="size-6" />
                    <span className="min-w-0 flex-1 truncate">@{c.owner?.username}</span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <FileText className="size-3.5" /> {fmtInt(c.files_count)}
                    </span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Star className="size-3.5" /> {fmtInt(c.stars_count)}
                    </span>
                    <span className="hidden tabular-nums sm:inline">{fmtBytes(c.bytes)}</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground-2">Créé le {fmtDate(c.created_at)}</p>
                </div>
              </li>
            ))}
          </ul>
          <Pagination offset={offset} limit={LIMIT} total={total} onChange={setOffset} />
        </>
      )}
    </>
  )
}

function CollectionMenu({ c, actions }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Actions pour ${c.title}`}
        className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground outline-none hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
      >
        <MoreHorizontal className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56 rounded-[14px] p-1.5">
        <DropdownMenuItem asChild>
          <Link to={`/admin/collections/${c.id}`}>
            <BookOpen /> Ouvrir
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => actions.toggleVisibility(c)}>
          {c.visibility === 'public' ? <EyeOff /> : <Eye />}
          {c.visibility === 'public' ? 'Rendre privé' : 'Rendre public'}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => actions.toggleFeatured(c)}>
          {c.is_featured ? <PinOff /> : <Pin />}
          {c.is_featured ? 'Retirer de la mise en avant' : 'Mettre en avant'}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onClick={() => actions.remove(c)}>
          <Trash2 /> Supprimer le cours
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
