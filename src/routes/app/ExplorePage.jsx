import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  FileText,
  Folder,
  FolderTree,
  Search,
  Star,
  StickyNote,
  Users,
  X,
} from 'lucide-react'
import gsap from 'gsap'
import { useGSAP } from '@gsap/react'

import { cn } from '@/lib/utils'
import { useSuggestedPeople, useSearchPeople } from '@/lib/queries/social'
import {
  useSearchCourses,
  usePopularCollections,
} from '@/lib/queries/collections'
import { useMyProfile } from '@/lib/queries/profile'
import { RevealItem, prefersReducedMotion } from '@/components/motion'
import { UserAvatar } from '@/components/social/UserAvatar'
import { VerifiedBadge } from '@/components/social/VerifiedBadge'
import { FollowButton } from '@/components/social/FollowButton'
import { UserListSkeleton } from '@/components/skeletons'
import { YouTubeMark } from '@/components/YouTubePlayer'

const FILTERS = [
  { id: 'all', label: 'Tout' },
  { id: 'people', label: 'Personnes' },
  { id: 'courses', label: 'Cours & fichiers' },
]

export default function ExplorePage() {
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('all')
  const scope = useRef(null)
  const inputRef = useRef(null)
  const q = search.trim()
  const searching = q.length >= 1

  useGSAP(
    () => {
      if (prefersReducedMotion()) return
      gsap.from('[data-rise]', {
        y: 14,
        opacity: 0,
        duration: 0.5,
        stagger: 0.08,
        ease: 'power3.out',
      })
    },
    { scope },
  )

  return (
    <div ref={scope} className="mx-auto w-full max-w-[1040px] px-4 py-8 sm:px-6">
      <h1 data-rise className="text-center text-4xl font-semibold leading-[1.05] sm:text-6xl">
        Qu’est-ce que tu{' '}
        <span className="italic text-primary">cherches ?</span>
      </h1>

      {/* Recherche */}
      <div data-rise className="group relative mx-auto mt-7 max-w-2xl">
        <Search className="pointer-events-none absolute left-5 top-1/2 size-5 -translate-y-1/2 text-primary" />
        <input
          ref={inputRef}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Rechercher une personne ou un cours…"
          aria-label="Rechercher"
          className="h-[62px] w-full rounded-full border border-border bg-card pl-13 pr-12 text-base outline-none transition-[border-color,box-shadow] placeholder:text-muted-foreground-2 focus:border-primary-line focus:shadow-[0_0_0_5px_var(--primary-soft)]"
        />
        {search && (
          <button
            type="button"
            onClick={() => {
              setSearch('')
              inputRef.current?.focus()
            }}
            aria-label="Effacer"
            className="absolute right-4 top-1/2 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-card-2 hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        )}
      </div>

      {/* Filtres */}
      <div data-rise className="mt-5 flex justify-center gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            onClick={() => setFilter(f.id)}
            className={cn(
              'rounded-full px-4 py-2 text-sm font-medium transition-colors',
              filter === f.id
                ? 'bg-foreground text-background'
                : 'border border-border text-muted-foreground hover:text-foreground',
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="mt-8 space-y-10">
        {filter !== 'courses' && <PeopleSection q={q} searching={searching} />}
        {filter !== 'people' && <CourseSection q={q} searching={searching} />}
      </div>
    </div>
  )
}

function PeopleSection({ q, searching }) {
  const { data: profile } = useMyProfile()
  const suggestions = useSuggestedPeople()
  const searchResults = useSearchPeople(q)
  const { data: profiles, isLoading } = searching ? searchResults : suggestions

  if (isLoading) return <UserListSkeleton />
  if (!profiles?.length) {
    if (searching) return null
    return (
      <EmptyState
        icon={<Users className="size-6" />}
        title="Personne à suggérer"
        text="Quand d’autres élèves rejoindront Cirasphère, des suggestions apparaîtront ici."
      />
    )
  }

  return (
    <section>
      <div className="mb-4 flex items-end justify-between border-b border-border pb-2">
        <h2 className="font-display text-xl font-semibold">
          {searching
            ? `Personnes · ${profiles.length}`
            : `Ta promo${profile?.promo ? ` · ${profile.promo}` : ''}`}
        </h2>
        {!searching && (
          <span className="font-meta text-xs text-muted-foreground-2">
            suggestions pour toi
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 min-[900px]:grid-cols-4">
        {profiles.map((p, i) => (
          <RevealItem key={p.id} delay={Math.min(i, 8) * 0.04}>
            <div className="flex h-full flex-col items-center rounded-[20px] border border-border bg-card p-4 text-center transition-colors hover:border-primary-line">
              <Link to={`/app/u/${p.username}`}>
                <UserAvatar profile={p} className="size-16" />
              </Link>
              <Link
                to={`/app/u/${p.username}`}
                className="mt-2 flex max-w-full items-center gap-1 font-medium hover:text-primary"
              >
                <span className="min-w-0 truncate">
                  {p.full_name || `@${p.username}`}
                </span>
                <VerifiedBadge verified={p.is_verified} className="shrink-0" />
              </Link>
              <p className="max-w-full truncate font-meta text-xs text-muted-foreground-2">
                @{p.username}
              </p>
              {!searching && reasonFor(p) && (
                <p className="mt-1 line-clamp-1 font-meta text-[11px] text-primary">
                  {reasonFor(p)}
                </p>
              )}
              <div className="mt-3 w-full [&>button]:w-full [&>button]:rounded-full">
                <FollowButton targetId={p.id} />
              </div>
            </div>
          </RevealItem>
        ))}
      </div>
    </section>
  )
}

/** Raison de suggestion lisible (promo > amis communs > popularité). */
function reasonFor(p) {
  if (p.same_promo) return 'Même promo'
  if (p.mutual_count > 0)
    return `${p.mutual_count} ami${p.mutual_count > 1 ? 's' : ''} en commun`
  if (p.follower_count > 0)
    return `${p.follower_count} abonné${p.follower_count > 1 ? 's' : ''}`
  return null
}

function CourseSection({ q, searching }) {
  if (searching && q.length >= 2) return <CourseSearchResults q={q} />
  return <PopularRanking />
}

function PopularRanking() {
  const { data: collections, isLoading } = usePopularCollections()
  if (isLoading) return <UserListSkeleton count={4} />
  if (!collections?.length) {
    return (
      <EmptyState
        icon={<FolderTree className="size-6" />}
        title="Aucun cours public"
        text="Quand des cours publics seront partagés, les plus étoilés s’afficheront ici."
      />
    )
  }
  const max = collections[0]?.star_count || 1

  return (
    <section>
      <div className="mb-4 border-b border-border pb-2">
        <h2 className="font-display text-xl font-semibold">
          Les plus étoilés de l’école
        </h2>
      </div>
      <div className="space-y-2">
        {collections.map((c, i) => (
          <RevealItem key={c.id} delay={Math.min(i, 8) * 0.04}>
            <Link
              to={`/app/collections/${c.id}`}
              className="group flex items-center gap-4 rounded-xl border border-border bg-card px-4 py-3 transition-colors hover:border-primary-line"
            >
              <span
                className={cn(
                  'w-7 shrink-0 text-center font-meta text-2xl font-semibold',
                  i === 0 ? 'text-ember' : 'text-muted-foreground-2',
                )}
              >
                {String(i + 1).padStart(2, '0')}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-display text-lg font-semibold group-hover:text-primary">
                  {c.title}
                </p>
                <p className="truncate font-meta text-xs text-muted-foreground">
                  {c.subject?.code ?? 'cours'}
                  {c.owner?.username && ` · @${c.owner.username}`}
                </p>
              </div>
              <div className="hidden w-28 shrink-0 md:block">
                <div className="h-1.5 overflow-hidden rounded-full bg-border">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${Math.round((c.star_count / max) * 100)}%` }}
                  />
                </div>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 font-meta text-sm text-ember">
                <Star className="size-4 fill-ember" />
                {c.star_count}
              </span>
            </Link>
          </RevealItem>
        ))}
      </div>
    </section>
  )
}

function CourseSearchResults({ q }) {
  const navigate = useNavigate()
  const { data: results, isLoading } = useSearchCourses(q)

  if (isLoading) return <UserListSkeleton count={4} />
  if (!results?.length) {
    return (
      <EmptyState
        icon={<FolderTree className="size-6" />}
        title="Aucun cours trouvé"
        text={`Rien ne correspond à « ${q} » dans les cours visibles.`}
      />
    )
  }

  return (
    <section>
      <div className="mb-4 border-b border-border pb-2">
        <h2 className="font-display text-xl font-semibold">
          Cours & fichiers · {results.length}
        </h2>
      </div>
      <div className="space-y-2">
        {results.map((r, i) => (
          <RevealItem
            key={`${r.result_kind}-${r.resource_id ?? r.collection_id}`}
            delay={Math.min(i, 8) * 0.04}
          >
            <button
              onClick={() => navigate(`/app/collections/${r.collection_id}`)}
              className="group flex w-full items-center gap-3 rounded-xl border border-border bg-card p-3.5 text-left transition-colors hover:border-primary-line"
            >
              <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-card-2">
                <ResultIcon kind={r.result_kind} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium group-hover:text-primary">
                  {r.name}
                </p>
                <p className="truncate font-meta text-xs text-muted-foreground">
                  {r.result_kind === 'collection'
                    ? 'cours'
                    : `dans ${r.collection_title}`}
                  {r.snippet && ` · ${r.snippet}`}
                </p>
              </div>
            </button>
          </RevealItem>
        ))}
      </div>
    </section>
  )
}

function ResultIcon({ kind }) {
  const cls = 'size-5 shrink-0'
  if (kind === 'collection') return <FolderTree className={`${cls} text-primary`} />
  if (kind === 'folder') return <Folder className={`${cls} text-ember`} />
  if (kind === 'note') return <StickyNote className={`${cls} text-primary`} />
  if (kind === 'youtube') return <YouTubeMark className={cls} />
  return <FileText className={`${cls} text-chart-3`} />
}

function EmptyState({ icon, title, text }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card px-6 py-16 text-center">
      <span className="inline-flex size-12 items-center justify-center rounded-xl bg-primary-soft text-primary">
        {icon}
      </span>
      <h2 className="mt-4 text-lg font-semibold">{title}</h2>
      <p className="mt-2 max-w-sm text-sm text-muted-foreground">{text}</p>
    </div>
  )
}
