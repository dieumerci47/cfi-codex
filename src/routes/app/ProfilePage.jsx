import { useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  Camera,
  Check,
  Globe,
  Loader2,
  Lock,
  MessageCircle,
  Pencil,
  Share2,
  Flag,
} from 'lucide-react'
import { format } from 'date-fns'
import { fr } from 'date-fns/locale'
import { toast } from 'sonner'
import gsap from 'gsap'
import { useGSAP } from '@gsap/react'

import { cn } from '@/lib/utils'
import { friendlyError } from '@/lib/errors'
import { useAuth } from '@/features/auth/AuthProvider'
import {
  useMyProfile,
  useProfileByUsername,
  useUpdateProfile,
  useUploadAvatar,
  useActivityHeatmap,
} from '@/lib/queries/profile'
import { useCollections } from '@/lib/queries/collections'
import {
  useUserPosts,
  useFollowCounts,
  useIsFriend,
  useFollowers,
  useFollowing,
} from '@/lib/queries/social'
import { useStartDM } from '@/lib/queries/chat'
import { useStories } from '@/lib/queries/statuses'
import { useAccent } from '@/components/accent-provider'
import { CountUp, prefersReducedMotion } from '@/components/motion'
import { UserAvatar } from '@/components/social/UserAvatar'
import { VerifiedBadge } from '@/components/social/VerifiedBadge'
import { StatusViewer } from '@/components/social/StatusBar'
import { FollowButton } from '@/components/social/FollowButton'
import { useReport } from '@/components/social/ReportDialog'
import { PostCard } from '@/components/social/PostCard'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ProfileSkeleton } from '@/components/skeletons'

export default function ProfilePage() {
  const { username } = useParams()
  const { user } = useAuth()
  const myProfile = useMyProfile()
  const otherProfile = useProfileByUsername(username)

  const isMe = !username
  const profile = isMe ? myProfile.data : otherProfile.data
  const isLoading = isMe ? myProfile.isLoading : otherProfile.isLoading

  if (isLoading) return <ProfileSkeleton />
  if (!profile) {
    return (
      <div className="px-4 py-20 text-center text-muted-foreground">
        Profil introuvable.
      </div>
    )
  }

  return <ProfileView profile={profile} self={profile.id === user?.id} />
}

function ProfileView({ profile, self }) {
  const report = useReport()
  const { data: counts } = useFollowCounts(profile.id)
  const { data: collections } = useCollections(profile.id)
  const { data: posts } = useUserPosts(profile.id)
  const { data: isFriend } = useIsFriend(profile.id)
  const { groups, storyOf } = useStories()
  const startDM = useStartDM()
  const update = useUpdateProfile()
  const uploadAvatar = useUploadAvatar()
  const navigate = useNavigate()
  const fileInput = useRef(null)
  const [storyIndex, setStoryIndex] = useState(null)
  const [followsTab, setFollowsTab] = useState(null) // 'followers' | 'following' | null
  const scope = useRef(null)

  const [editing, setEditing] = useState(false)
  const [fullName, setFullName] = useState(profile.full_name ?? '')
  const [promo, setPromo] = useState(profile.promo ?? '')
  const [bio, setBio] = useState(profile.bio ?? '')
  const [avatarUrl, setAvatarUrl] = useState(profile.avatar_url ?? null)
  const [preview, setPreview] = useState(null)
  const busy = update.isPending || uploadAvatar.isPending

  const story = self || editing ? null : storyOf(profile.id)

  const publicCount = (collections ?? []).filter(
    (c) => c.visibility === 'public',
  ).length
  const fileCount = (collections ?? []).reduce(
    (a, c) => a + (c.resources?.[0]?.count ?? 0),
    0,
  )

  const startEdit = () => {
    setFullName(profile.full_name ?? '')
    setPromo(profile.promo ?? '')
    setBio(profile.bio ?? '')
    setAvatarUrl(profile.avatar_url ?? null)
    setPreview(null)
    setEditing(true)
  }
  const cancelEdit = () => {
    setEditing(false)
    setPreview(null)
  }

  const pickAvatar = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setPreview(URL.createObjectURL(file))
    try {
      const url = await uploadAvatar.mutateAsync(file)
      setAvatarUrl(url)
    } catch (err) {
      toast.error(friendlyError(err, 'Échec du téléversement de l’avatar.'))
      setPreview(null)
    }
  }

  const saveEdit = async () => {
    if (!fullName.trim()) {
      toast.error('Indique ton nom.')
      return
    }
    try {
      await update.mutateAsync({
        full_name: fullName.trim(),
        promo: promo.trim() || null,
        bio: bio.trim() || null,
        avatar_url: avatarUrl,
      })
      toast.success('Profil mis à jour ✦')
      setEditing(false)
      setPreview(null)
    } catch (err) {
      toast.error(friendlyError(err, 'Impossible de mettre à jour ton profil.'))
    }
  }

  const shareProfile = async () => {
    const url = `${window.location.origin}/app/u/${profile.username}`
    try {
      if (navigator.share) await navigator.share({ url, title: profile.full_name })
      else {
        await navigator.clipboard.writeText(url)
        toast.success('Lien du profil copié ✦')
      }
    } catch {
      /* annulé */
    }
  }

  const onMessage = async () => {
    try {
      const convId = await startDM.mutateAsync(profile.id)
      navigate(`/app/messages/${convId}`)
    } catch (err) {
      toast.error(friendlyError(err, 'Impossible d’ouvrir la conversation.'))
    }
  }

  useGSAP(
    () => {
      if (prefersReducedMotion()) return
      const tl = gsap.timeline({ defaults: { ease: 'power3.out' } })
      tl.from('[data-pf="banner"]', { opacity: 0, duration: 0.5 })
        .from(
          '[data-pf="avatar"]',
          { scale: 0.5, opacity: 0, duration: 0.55, ease: 'back.out(1.7)' },
          '-=0.25',
        )
        .from('[data-pf="reveal"]', { y: 16, opacity: 0, duration: 0.45, stagger: 0.08 }, '-=0.2')
    },
    { scope },
  )

  return (
    <div ref={scope} className="mx-auto w-full max-w-4xl pb-6">
      {/* Bannière accent → braise + hachures */}
      <div
        data-pf="banner"
        className="relative h-36 overflow-hidden sm:h-48"
        style={{
          background: 'linear-gradient(120deg, var(--primary), var(--ember))',
        }}
      >
        <div
          aria-hidden
          className="absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'repeating-linear-gradient(135deg, transparent 0 10px, rgba(0,0,0,.4) 10px 11px)',
          }}
        />
      </div>

      <div className="px-4 sm:px-6">
        {/* Avatar + actions */}
        <div className="-mt-12 flex items-end justify-between gap-3 sm:-mt-14">
          {editing ? (
            <span data-pf="avatar" className="block shrink-0">
              <button
                type="button"
                onClick={() => fileInput.current?.click()}
                aria-label="Changer la photo de profil"
                className="group relative block rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <UserAvatar
                  profile={{ ...profile, avatar_url: preview || avatarUrl }}
                  className="size-24 rounded-full ring-4 ring-card sm:size-28"
                />
                <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/45 text-white">
                  {uploadAvatar.isPending ? (
                    <Loader2 className="size-6 animate-spin" />
                  ) : (
                    <Camera className="size-6" />
                  )}
                </span>
              </button>
              <input
                ref={fileInput}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={pickAvatar}
              />
            </span>
          ) : story ? (
            <button
              type="button"
              data-pf="avatar"
              onClick={() => setStoryIndex(story.index)}
              aria-label={`Voir la story de ${profile.full_name || profile.username}`}
              className={cn(
                'block shrink-0 rounded-full p-1 outline-none transition-transform active:scale-95',
                story.allSeen ? 'bg-border' : 'bg-linear-to-tr from-primary to-ember',
              )}
            >
              <UserAvatar
                profile={profile}
                className="size-24 rounded-full ring-4 ring-card sm:size-28"
              />
            </button>
          ) : (
            <span data-pf="avatar" className="block shrink-0">
              <UserAvatar
                profile={profile}
                className="size-24 rounded-full ring-4 ring-card sm:size-28"
              />
            </span>
          )}

          <div className="mb-1 flex items-center gap-2">
            {self ? (
              editing ? (
                <>
                  <Button variant="ghost" size="sm" onClick={cancelEdit} disabled={busy}>
                    Annuler
                  </Button>
                  <Button size="sm" onClick={saveEdit} disabled={busy || !fullName.trim()}>
                    {update.isPending ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <>
                        <Check className="size-4" /> Enregistrer
                      </>
                    )}
                  </Button>
                </>
              ) : (
                <>
                  <Button variant="outline" size="sm" className="rounded-full" onClick={startEdit}>
                    <Pencil className="size-4" /> Modifier le profil
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    className="rounded-full"
                    aria-label="Partager mon profil"
                    onClick={shareProfile}
                  >
                    <Share2 className="size-4" />
                  </Button>
                </>
              )
            ) : (
              <>
                {isFriend && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="rounded-full"
                    onClick={onMessage}
                    disabled={startDM.isPending}
                  >
                    {startDM.isPending ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <MessageCircle className="size-4" />
                    )}
                    Message
                  </Button>
                )}
                <div className="[&>button]:rounded-full">
                  <FollowButton targetId={profile.id} />
                </div>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="rounded-full text-muted-foreground"
                  aria-label="Signaler ce profil"
                  title="Signaler ce profil"
                  onClick={() => report({ type: 'profile', id: profile.id })}
                >
                  <Flag className="size-4" />
                </Button>
              </>
            )}
          </div>
        </div>

        {/* Identité */}
        <div data-pf="reveal" className="mt-3">
          {editing ? (
            <div className="space-y-3">
              <input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                maxLength={60}
                placeholder="Ton nom complet"
                aria-label="Nom complet"
                className="w-full rounded-none border-0 border-b border-border bg-transparent pb-1 font-display text-3xl font-semibold leading-tight outline-none transition-colors placeholder:text-muted-foreground/60 focus:border-primary"
              />
              <p className="font-meta text-sm text-muted-foreground">
                @{profile.username}{' '}
                <span className="text-muted-foreground-2">(pseudo non modifiable)</span>
              </p>
              <input
                value={promo}
                onChange={(e) => setPromo(e.target.value)}
                maxLength={40}
                placeholder="Promo / filière (optionnel)"
                aria-label="Promo ou filière"
                className="w-full max-w-xs rounded-lg border border-input bg-background px-3 py-1.5 text-sm outline-none transition-colors focus:border-primary"
              />
              <div>
                <Textarea
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  rows={3}
                  maxLength={160}
                  placeholder="Ce que tu étudies, ce que tu partages…"
                  aria-label="Bio"
                />
                <p className="mt-1 text-right font-meta text-xs text-muted-foreground">
                  {bio.length}/160
                </p>
              </div>
            </div>
          ) : (
            <>
              <h1 className="flex items-center gap-2 font-display text-4xl font-semibold leading-none sm:text-5xl">
                {profile.full_name || `@${profile.username}`}
                <VerifiedBadge verified={profile.is_verified} className="size-6" />
              </h1>
              <p className="mt-2 font-meta text-sm text-muted-foreground">
                @{profile.username}
                {profile.promo ? ` · ${profile.promo}` : ''}
                {profile.created_at
                  ? ` · membre depuis ${format(new Date(profile.created_at), 'MMM yyyy', { locale: fr })}`
                  : ''}
              </p>
              {profile.bio && (
                <p className="mt-3 max-w-prose text-sm leading-relaxed text-foreground-soft">
                  {profile.bio}
                </p>
              )}
            </>
          )}
        </div>

        {/* Compteurs */}
        {!editing && (
          <div data-pf="reveal" className="mt-4 flex flex-wrap gap-x-5 gap-y-2 font-meta text-sm text-muted-foreground">
            <Counter value={publicCount} label="cours publics" />
            <Counter value={fileCount} label="fichiers" />
            <Counter
              value={counts?.followers ?? 0}
              label="abonnés"
              onClick={() => setFollowsTab('followers')}
            />
            <Counter
              value={counts?.following ?? 0}
              label="abonnements"
              onClick={() => setFollowsTab('following')}
            />
          </div>
        )}

        {/* Activité + Ta couleur */}
        {!editing && (
          <div
            data-pf="reveal"
            className={cn(
              'mt-6 grid gap-4',
              self ? 'lg:grid-cols-[1fr_300px]' : 'grid-cols-1',
            )}
          >
            <ActivityCard userId={profile.id} />
            {self && <ColorCard onPick={(id) => update.mutate({ accent_color: id })} />}
          </div>
        )}

        {/* Onglets */}
        {!editing && (
          <ProfileTabs
            collections={collections}
            posts={posts}
            publicCount={publicCount}
          />
        )}
      </div>

      {storyIndex != null && (
        <StatusViewer
          groups={groups}
          startIndex={storyIndex}
          onClose={() => setStoryIndex(null)}
        />
      )}

      <FollowsDialog
        userId={profile.id}
        tab={followsTab}
        onTab={setFollowsTab}
      />
    </div>
  )
}

function Counter({ value, label, onClick }) {
  const inner = (
    <>
      <b className="font-semibold text-foreground">
        <CountUp value={value} />
      </b>{' '}
      {label}
    </>
  )
  if (!onClick) return <span>{inner}</span>
  return (
    <button
      onClick={onClick}
      className="transition-colors hover:text-foreground"
    >
      {inner}
    </button>
  )
}

/** Dialog listant les abonnés / abonnements, avec onglets soulignés. */
function FollowsDialog({ userId, tab, onTab }) {
  const open = tab != null
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onTab(null)}>
      <DialogContent className="max-w-md gap-0 overflow-hidden rounded-[22px] p-0">
        <DialogHeader className="px-5 pt-5">
          <DialogTitle className="font-display text-xl">Relations</DialogTitle>
        </DialogHeader>

        <div className="mt-3 flex gap-6 border-b border-border px-5">
          <FollowsTab
            active={tab === 'followers'}
            onClick={() => onTab('followers')}
          >
            Abonnés
          </FollowsTab>
          <FollowsTab
            active={tab === 'following'}
            onClick={() => onTab('following')}
          >
            Abonnements
          </FollowsTab>
        </div>

        {open && (
          <FollowsList
            userId={userId}
            kind={tab}
            onNavigate={() => onTab(null)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function FollowsTab({ active, onClick, children }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        '-mb-px border-b-2 pb-2.5 text-sm font-semibold transition-colors',
        active
          ? 'border-primary text-foreground'
          : 'border-transparent text-muted-foreground hover:text-foreground',
      )}
    >
      {children}
    </button>
  )
}

function FollowsList({ userId, kind, onNavigate }) {
  const { user } = useAuth()
  const followers = useFollowers(kind === 'followers' ? userId : null)
  const following = useFollowing(kind === 'following' ? userId : null)
  const { data, isLoading } = kind === 'followers' ? followers : following

  return (
    <div className="max-h-[56vh] min-h-32 overflow-y-auto px-2 py-2">
      {isLoading ? (
        <div className="flex justify-center py-10">
          <Loader2 className="size-5 animate-spin text-muted-foreground" />
        </div>
      ) : !data?.length ? (
        <p className="py-10 text-center text-sm text-muted-foreground">
          {kind === 'followers'
            ? 'Personne ne suit ce profil pour l’instant.'
            : 'Aucun abonnement pour l’instant.'}
        </p>
      ) : (
        <div className="space-y-0.5">
          {data.map((p) => (
            <div
              key={p.id}
              className="flex items-center gap-3 rounded-xl px-3 py-2 transition-colors hover:bg-card-2"
            >
              <Link
                to={`/app/u/${p.username}`}
                onClick={onNavigate}
                className="flex min-w-0 flex-1 items-center gap-3"
              >
                <UserAvatar profile={p} className="size-11 shrink-0" />
                <div className="min-w-0">
                  <p className="flex items-center gap-1 truncate font-medium">
                    <span className="truncate">
                      {p.full_name || `@${p.username}`}
                    </span>
                    <VerifiedBadge verified={p.is_verified} className="shrink-0" />
                  </p>
                  <p className="truncate font-meta text-xs text-muted-foreground-2">
                    @{p.username}
                  </p>
                </div>
              </Link>
              {p.id !== user?.id && (
                <div className="shrink-0 [&>button]:rounded-full">
                  <FollowButton targetId={p.id} />
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

/** Carte « Ton activité » — heatmap style GitHub (26 sem × 7 j). */
function ActivityCard({ userId }) {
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
  // Série de jours consécutifs actifs (en remontant depuis aujourd'hui).
  let streak = 0
  for (let i = cells.length - 1; i >= 0; i--) {
    if (cells[i].count > 0) streak++
    else break
  }
  const op = [0, 0.3, 0.5, 0.75, 1]
  const level = (c) => (c === 0 ? 0 : c < 2 ? 1 : c < 4 ? 2 : c < 6 ? 3 : 4)

  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <h2 className="font-display text-xl font-semibold">Ton activité</h2>
      <div
        className="mt-4 grid grid-flow-col grid-rows-7 gap-[3px] overflow-x-auto"
        style={{ gridAutoColumns: '11px' }}
      >
        {cells.map((c) => {
          const l = level(c.count)
          return (
            <span
              key={c.key}
              title={`${c.key} · ${c.count}`}
              className="size-[11px] rounded-[2px]"
              style={{
                background:
                  l === 0
                    ? 'var(--card-2)'
                    : `color-mix(in srgb, var(--primary) ${op[l] * 100}%, var(--card-2))`,
              }}
            />
          )
        })}
      </div>
      <div className="mt-3 flex items-center justify-between font-meta text-xs text-muted-foreground-2">
        <span>
          {total} contribution{total > 1 ? 's' : ''} · série de {streak} jour
          {streak > 1 ? 's' : ''}
        </span>
        <span className="flex items-center gap-1">
          moins
          {[0, 1, 2, 3, 4].map((l) => (
            <span
              key={l}
              className="size-2.5 rounded-[2px]"
              style={{
                background:
                  l === 0
                    ? 'var(--card-2)'
                    : `color-mix(in srgb, var(--primary) ${op[l] * 100}%, var(--card-2))`,
              }}
            />
          ))}
          plus
        </span>
      </div>
    </section>
  )
}

/** Carte « Ta couleur » — 5 pastilles d'accent. */
function ColorCard({ onPick }) {
  const { accent, setAccent, accents } = useAccent()
  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <h2 className="font-display text-xl font-semibold">Ta couleur</h2>
      <p className="mt-1 font-meta text-xs text-muted-foreground-2">
        Elle teinte toute ton app : boutons, liens, avatar.
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        {accents.map((a) => (
          <button
            key={a.id}
            type="button"
            aria-label={a.name}
            title={a.name}
            onClick={() => {
              setAccent(a.id)
              onPick?.(a.id)
            }}
            className={cn(
              'size-10 rounded-full transition-transform hover:scale-105',
              accent === a.id && 'ring-2 ring-offset-2 ring-offset-card',
            )}
            style={{ background: a.dark, '--tw-ring-color': a.dark }}
          />
        ))}
      </div>
    </section>
  )
}

function ProfileTabs({ collections, posts, publicCount }) {
  const [tab, setTab] = useState('collections')
  const tabs = [
    { id: 'collections', label: `Collections publiques (${publicCount})` },
    { id: 'posts', label: `Posts (${posts?.length ?? 0})` },
  ]
  const publicCollections = (collections ?? []).filter(
    (c) => c.visibility === 'public',
  )

  return (
    <div data-pf="reveal" className="mt-6">
      <div className="flex gap-6 border-b border-border">
        {tabs.map((t) => (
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

      {tab === 'collections' ? (
        publicCollections.length ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {publicCollections.map((c) => (
              <Link
                key={c.id}
                to={`/app/collections/${c.id}`}
                className="group flex items-center gap-3 rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary-line"
              >
                <span className="inline-flex size-10 items-center justify-center rounded-lg bg-primary-soft text-primary">
                  {c.visibility === 'private' ? (
                    <Lock className="size-5" />
                  ) : (
                    <Globe className="size-5" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium group-hover:text-primary">
                    {c.title}
                  </p>
                  <p className="font-meta text-xs text-muted-foreground">
                    {c.subject?.code ?? 'cours'} ·{' '}
                    {c.resources?.[0]?.count ?? 0} fich.
                  </p>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <EmptyTab label="Aucun cours public pour l’instant." />
        )
      ) : posts?.length ? (
        <div className="mt-4 space-y-4">
          {posts.map((p) => (
            <PostCard key={p.id} post={p} />
          ))}
        </div>
      ) : (
        <EmptyTab label="Aucun post pour l’instant." />
      )}
    </div>
  )
}

function EmptyTab({ label }) {
  return (
    <div className="mt-4 rounded-xl border border-dashed border-border bg-card px-6 py-12 text-center text-sm text-muted-foreground">
      {label}
    </div>
  )
}
