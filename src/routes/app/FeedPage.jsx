import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { FileText, Loader2, MessageCircle, Sparkles, UserPlus } from 'lucide-react'

import { cn } from '@/lib/utils'
import { useAuth } from '@/features/auth/AuthProvider'
import { useFeed, useMyFollowing, useSuggestedPeople } from '@/lib/queries/social'
import { useMyProfile } from '@/lib/queries/profile'
import { useCollections, useCollectionsUnseen } from '@/lib/queries/collections'
import { useTotalUnread } from '@/lib/queries/chat'
import { useNotifications } from '@/lib/queries/notifications'
import { PostComposer } from '@/components/social/PostComposer'
import { PostCard } from '@/components/social/PostCard'
import { StatusBar } from '@/components/social/StatusBar'
import { useFeatureFlags } from '@/lib/queries/settings'
import { FollowButton } from '@/components/social/FollowButton'
import { VerifiedBadge } from '@/components/social/VerifiedBadge'
import { FeedSkeleton } from '@/components/skeletons'
import { RevealItem } from '@/components/motion'

const TABS = [
  { id: 'foryou', label: 'Pour toi' },
  { id: 'following', label: 'Abonnements' },
  { id: 'promo', label: 'Ma promo' },
]

function greeting() {
  const h = new Date().getHours()
  if (h < 5) return 'Bonne nuit'
  if (h < 18) return 'Bonjour'
  return 'Bonsoir'
}

export default function FeedPage() {
  const { user } = useAuth()
  const { data: profile } = useMyProfile()
  const { data, isLoading, fetchNextPage, hasNextPage, isFetchingNextPage } =
    useFeed()
  const { data: following } = useMyFollowing()
  const [params, setParams] = useSearchParams()
  const sentinelRef = useRef(null)
  const [tab, setTab] = useState('foryou')

  const compose = params.get('compose') === '1'

  const posts = useMemo(() => {
    const seen = new Set()
    const out = []
    for (const page of data?.pages ?? []) {
      for (const p of page.posts ?? []) {
        if (!seen.has(p.id)) {
          seen.add(p.id)
          out.push(p)
        }
      }
    }
    return out
  }, [data])

  const visible = useMemo(() => {
    if (tab === 'following')
      return posts.filter(
        (p) => p.author_id === user?.id || following?.has(p.author_id),
      )
    if (tab === 'promo')
      return posts.filter(
        (p) => p.author?.promo && p.author.promo === profile?.promo,
      )
    return posts
  }, [tab, posts, following, profile?.promo, user?.id])

  // Lien profond depuis une notification (?post=<id>&c=<commentId>)
  const [target, setTarget] = useState(null)
  useEffect(() => {
    const postId = params.get('post')
    if (!postId) return
    setTarget({ id: postId, expand: !!params.get('c') })
    const next = new URLSearchParams(params)
    next.delete('post')
    next.delete('c')
    setParams(next, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params])

  useEffect(() => {
    if (!target || isLoading) return
    const el = document.getElementById(`post-${target.id}`)
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    const t = setTimeout(() => setTarget(null), 2400)
    return () => clearTimeout(t)
  }, [target, isLoading, posts])

  useEffect(() => {
    const el = sentinelRef.current
    if (!el || !hasNextPage) return
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && !isFetchingNextPage) fetchNextPage()
      },
      { rootMargin: '600px' },
    )
    obs.observe(el)
    return () => obs.disconnect()
  }, [hasNextPage, isFetchingNextPage, fetchNextPage])

  const flags = useFeatureFlags()
  const firstName =
    profile?.full_name?.split(' ')[0] || profile?.username || 'toi'
  const today = new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date())

  return (
    <div className="mx-auto max-w-6xl min-[1240px]:grid min-[1240px]:grid-cols-[minmax(0,1fr)_320px] min-[1240px]:gap-8 min-[1240px]:px-8">
      <main className="mx-auto w-full max-w-2xl px-4 py-6 sm:px-6 min-[1240px]:mx-0 min-[1240px]:max-w-none min-[1240px]:px-0">
        <div className="mb-5">
          <p className="font-meta text-xs text-muted-foreground-2">
            {today}
            {profile?.promo ? ` · ${profile.promo}` : ''}
          </p>
          <h1 className="mt-1 text-3xl font-semibold sm:text-4xl">
            {greeting()},{' '}
            <span className="italic text-primary">{firstName}.</span>
          </h1>
        </div>

        <SinceLastVisit />

        {/* Statuts éphémères 24 h */}
        {flags.statuses && (
          <div className="mb-4 flex gap-3 overflow-x-auto pb-1">
            <StatusBar />
          </div>
        )}

        {flags.posts && (
          <PostComposer autoFocus={compose} shareCollectionId={params.get('share') || ''} />
        )}

        {/* Onglets soulignés */}
        <div className="mt-5 flex gap-6 border-b border-border">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                '-mb-px border-b-2 pb-2.5 text-sm font-medium transition-colors',
                tab === t.id
                  ? 'border-primary text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        {isLoading ? (
          <div className="mt-4">
            <FeedSkeleton />
          </div>
        ) : visible.length ? (
          <>
            <div className="mt-4 space-y-4">
              {visible.map((p) => (
                <RevealItem key={p.id}>
                  <PostCard
                    post={p}
                    highlight={target?.id === p.id}
                    defaultExpanded={target?.id === p.id && target.expand}
                  />
                </RevealItem>
              ))}
            </div>

            <div ref={sentinelRef} className="h-10" />
            {isFetchingNextPage && (
              <div className="flex justify-center py-4">
                <Loader2 className="size-5 animate-spin text-muted-foreground" />
              </div>
            )}
            {!hasNextPage && tab === 'foryou' && (
              <p className="py-6 text-center font-meta text-xs text-muted-foreground">
                Tu es à jour ✦
              </p>
            )}
          </>
        ) : (
          <EmptyFeed tab={tab} />
        )}
      </main>

      <aside className="hidden py-6 min-[1240px]:block">
        <FeedRail />
      </aside>
    </div>
  )
}

/** Trois tuiles « depuis ta dernière visite ». */
function SinceLastVisit() {
  const { data: unseen } = useCollectionsUnseen()
  const unreadMsgs = useTotalUnread()
  const { data: notifs } = useNotifications()

  const newFiles = [...(unseen?.values() ?? [])].reduce((a, b) => a + b, 0)
  const newFollowers = (notifs ?? []).filter(
    (n) => n.type === 'follow' && !n.read,
  ).length

  const tiles = [
    { to: '/app/collections', n: newFiles, label: 'nouveaux fichiers', icon: FileText },
    { to: '/app/messages', n: unreadMsgs, label: 'messages non lus', icon: MessageCircle },
    { to: '/app/notifications', n: newFollowers, label: 'nouveaux abonnés', icon: UserPlus },
  ]

  if (newFiles + unreadMsgs + newFollowers === 0) return null

  return (
    <div className="mb-5 grid gap-3 min-[560px]:grid-cols-3">
      {tiles.map((t) => (
        <Link
          key={t.label}
          to={t.to}
          className="rounded-2xl border border-border bg-card p-4 transition-colors hover:border-primary-line"
        >
          <t.icon className="size-4 text-muted-foreground-2" />
          <p className="mt-2 font-display text-3xl font-semibold leading-none text-primary">
            {t.n}
          </p>
          <p className="mt-1 font-meta text-xs text-muted-foreground">
            {t.label}
          </p>
        </Link>
      ))}
    </div>
  )
}

function EmptyFeed({ tab }) {
  return (
    <div className="mt-8 flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card px-6 py-16 text-center">
      <span className="inline-flex size-12 items-center justify-center rounded-xl bg-primary-soft text-primary">
        <Sparkles className="size-6" />
      </span>
      <h2 className="mt-4 text-lg font-semibold">
        {tab === 'foryou'
          ? 'Rien à afficher… pour l’instant'
          : 'Rien ici pour ce filtre'}
      </h2>
      <p className="mt-2 max-w-sm text-sm text-muted-foreground">
        {tab === 'following'
          ? 'Suis des camarades dans l’Explorateur pour remplir cet onglet.'
          : tab === 'promo'
            ? 'Personne de ta promo n’a encore publié.'
            : 'Publie ton premier post ci-dessus, ou file dans l’Explorateur pour suivre des camarades.'}
      </p>
    </div>
  )
}

/** Rail de droite : étagères + suggestions. */
function FeedRail() {
  const { user } = useAuth()
  const { data: collections } = useCollections(user?.id)
  const { data: suggestions } = useSuggestedPeople()

  const shelf = (collections ?? []).slice(0, 7)
  const people = (suggestions ?? []).slice(0, 2)

  return (
    <div className="sticky top-6 space-y-6">
      {shelf.length > 0 && (
        <section>
          <h2 className="mb-3 font-meta text-xs uppercase tracking-wide text-muted-foreground-2">
            Tes étagères
          </h2>
          <div className="rounded-2xl border border-border bg-card p-4">
            <div className="flex items-end justify-center gap-1.5">
              {shelf.map((c, i) => (
                <BookSpine key={c.id} collection={c} i={i} />
              ))}
            </div>
            <div className="mt-0 h-1.5 rounded-full bg-border-strong" />
          </div>
        </section>
      )}

      {people.length > 0 && (
        <section>
          <h2 className="mb-3 font-meta text-xs uppercase tracking-wide text-muted-foreground-2">
            Dans ta promo
          </h2>
          <div className="space-y-2">
            {people.map((p) => (
              <div
                key={p.id}
                className="flex items-center gap-3 rounded-2xl border border-border bg-card p-3"
              >
                <Link to={`/app/u/${p.username}`} className="shrink-0">
                  <span className="inline-flex size-10 items-center justify-center overflow-hidden rounded-full bg-primary-soft font-meta text-xs font-semibold text-primary">
                    {p.avatar_url ? (
                      <img
                        src={p.avatar_url}
                        alt=""
                        className="size-full object-cover"
                      />
                    ) : (
                      (p.full_name || p.username || '?')
                        .split(/\s+/)
                        .slice(0, 2)
                        .map((w) => w[0]?.toUpperCase())
                        .join('')
                    )}
                  </span>
                </Link>
                <div className="min-w-0 flex-1">
                  <Link
                    to={`/app/u/${p.username}`}
                    className="flex items-center gap-1 truncate text-sm font-medium hover:text-primary"
                  >
                    {p.full_name || `@${p.username}`}
                    <VerifiedBadge verified={p.is_verified} />
                  </Link>
                  <p className="truncate font-meta text-[11px] text-primary">
                    {p.same_promo
                      ? 'même promo'
                      : p.mutual_count > 0
                        ? `${p.mutual_count} ami${p.mutual_count > 1 ? 's' : ''} en commun`
                        : 'populaire'}
                  </p>
                </div>
                <FollowButton targetId={p.id} />
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

const SPINE_COLORS = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)',
]
const SPINE_HEIGHTS = [148, 120, 136, 108, 142, 124, 132]

function BookSpine({ collection, i }) {
  const hash = [...collection.id].reduce((a, c) => a + c.charCodeAt(0), 0)
  const color = SPINE_COLORS[hash % SPINE_COLORS.length]
  const height = SPINE_HEIGHTS[i % SPINE_HEIGHTS.length]
  return (
    <Link
      to={`/app/collections/${collection.id}`}
      title={collection.title}
      className="group flex w-8 items-start justify-center overflow-hidden rounded-t-sm transition-transform hover:-translate-y-1"
      style={{
        height,
        background: `color-mix(in srgb, ${color} 24%, var(--card-2))`,
        borderTop: `3px solid ${color}`,
      }}
    >
      <span className="mt-2 truncate font-meta text-[10px] font-semibold text-foreground-soft [writing-mode:vertical-rl]">
        {collection.title}
      </span>
    </Link>
  )
}
