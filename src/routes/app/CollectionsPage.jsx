import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Lock, Globe, Plus, Loader2, BookMarked } from 'lucide-react'
import { formatDistanceToNow } from 'date-fns'
import { fr } from 'date-fns/locale'
import gsap from 'gsap'
import { useGSAP } from '@gsap/react'

import { cn } from '@/lib/utils'
import { friendlyError } from '@/lib/errors'
import {
  useCollections,
  useCreateCollection,
  useSubjects,
  useMemberCollections,
  useCollectionsUnseen,
} from '@/lib/queries/collections'
import { prefersReducedMotion } from '@/components/motion'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { CollectionGridSkeleton } from '@/components/skeletons'
import { coverColor } from '@/lib/cover'
import { toast } from 'sonner'

export default function CollectionsPage() {
  const mine = useCollections()
  const editing = useMemberCollections('editor')
  const followed = useMemberCollections('follower')
  const { data: unseen } = useCollectionsUnseen()
  const scope = useRef(null)
  const [tab, setTab] = useState('mine')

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

  const counts = useMemo(() => {
    const files = (mine.data ?? []).reduce(
      (a, c) => a + (c.resources?.[0]?.count ?? 0),
      0,
    )
    const since = (mine.data ?? []).reduce((min, c) => {
      const d = new Date(c.created_at)
      return !min || d < min ? d : min
    }, null)
    return { courses: mine.data?.length ?? 0, files, since }
  }, [mine.data])

  const TABS = [
    { id: 'mine', label: 'Mes cours', query: mine },
    { id: 'editing', label: 'Je collabore', query: editing },
    { id: 'followed', label: 'Suivis', query: followed },
  ]

  return (
    <div ref={scope} className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6">
      <div data-rise>
        <p className="font-meta text-xs text-muted-foreground-2">
          tes collections · accessibles partout, pour toujours
        </p>
        <h1 className="mt-1 text-4xl font-semibold">
          Ta <span className="italic text-primary">bibliothèque</span>
        </h1>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-meta text-xs text-muted-foreground">
          <span>
            <span className="text-foreground">{counts.courses}</span> cours
          </span>
          <span>
            <span className="text-foreground">{counts.files}</span> fichiers
          </span>
          {counts.since && (
            <span>
              depuis{' '}
              {formatDistanceToNow(counts.since, { addSuffix: false, locale: fr })}
            </span>
          )}
        </div>
      </div>

      {/* Onglets soulignés */}
      <div data-rise className="mt-6 flex gap-6 border-b border-border">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              '-mb-px flex items-center gap-1.5 border-b-2 pb-2.5 text-sm font-medium transition-colors',
              tab === t.id
                ? 'border-primary text-foreground'
                : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {t.label} ({t.query.data?.length ?? 0})
            {tabHasUnseen(t.query.data, unseen) && (
              <span className="size-1.5 rounded-full bg-ember" />
            )}
          </button>
        ))}
      </div>

      <div className="mt-5">
        {tab === 'mine' && (
          <CollectionGrid query={mine} unseen={unseen} withNew empty={<EmptyState />} />
        )}
        {tab === 'editing' && (
          <CollectionGrid
            query={editing}
            unseen={unseen}
            empty={
              <SimpleEmpty label="Aucune collaboration pour l’instant. Quand on t’invitera à éditer un cours, il apparaîtra ici." />
            }
          />
        )}
        {tab === 'followed' && (
          <CollectionGrid
            query={followed}
            unseen={unseen}
            empty={
              <SimpleEmpty label="Tu ne suis aucun cours. Ouvre un cours public et clique sur « Suivre »." />
            }
          />
        )}
      </div>
    </div>
  )
}

function tabHasUnseen(list, unseen) {
  if (!list || !unseen) return false
  return list.some((c) => (unseen.get(c.id) ?? 0) > 0)
}

function CollectionGrid({ query, empty, unseen, withNew = false }) {
  if (query.isLoading) return <CollectionGridSkeleton />
  if (!query.data?.length) return empty
  return (
    <div className="grid grid-cols-2 gap-4 min-[640px]:grid-cols-3 min-[1240px]:grid-cols-4">
      {withNew && (
        <NewCollectionDialog
          trigger={
            <button className="flex aspect-[3/4] flex-col items-center justify-center gap-2 rounded-[6px_18px_18px_6px] border-2 border-dashed border-border-strong text-muted-foreground transition-colors hover:border-primary-line hover:text-primary">
              <Plus className="size-7" />
              <span className="text-sm font-medium">Nouvelle collection</span>
            </button>
          }
        />
      )}
      {query.data.map((c) => (
        <BookCover key={c.id} collection={c} unseenCount={unseen?.get(c.id) ?? 0} />
      ))}
    </div>
  )
}

function SimpleEmpty({ label }) {
  return (
    <div className="rounded-2xl border border-dashed border-border bg-card px-6 py-12 text-center text-sm text-muted-foreground">
      {label}
    </div>
  )
}

function BookCover({ collection, unseenCount = 0 }) {
  const isPrivate = collection.visibility === 'private'
  const code =
    collection.subject?.code || collection.title.slice(0, 3).toUpperCase()
  const owner = collection.owner?.username
  const files = collection.resources?.[0]?.count ?? 0
  const color = coverColor(collection.id)

  return (
    <Link
      to={`/app/collections/${collection.id}`}
      className="group relative flex aspect-[3/4] flex-col overflow-hidden rounded-[6px_18px_18px_6px] border border-border p-4 pl-5 transition-transform duration-200 hover:-translate-y-1.5 hover:-rotate-1"
      style={{
        background: `linear-gradient(165deg, color-mix(in srgb, ${color} 40%, var(--card-2)), var(--card-2) 62%)`,
        boxShadow:
          'inset 10px 0 0 rgba(0,0,0,.25), 0 18px 30px -18px rgba(0,0,0,.7)',
      }}
    >
      {/* lignes de page */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            'repeating-linear-gradient(0deg, transparent 0 22px, #fff 22px 23px)',
        }}
      />

      <div className="relative flex items-start justify-between">
        <span
          className="font-meta text-xs font-semibold tracking-[0.2em]"
          style={{ color }}
        >
          {code}
        </span>
        {unseenCount > 0 ? (
          <span className="rounded-full bg-ember/20 px-2 py-0.5 font-meta text-[11px] font-semibold text-ember">
            {unseenCount} nouv.
          </span>
        ) : (
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-meta text-[11px]',
              isPrivate ? 'bg-ember/15 text-ember' : 'bg-primary-soft text-primary',
            )}
          >
            {isPrivate ? (
              <>
                <Lock className="size-3" /> privé
              </>
            ) : (
              <>
                <Globe className="size-3" /> public
              </>
            )}
          </span>
        )}
      </div>

      <div className="relative mt-auto">
        <h3 className="line-clamp-3 font-display text-xl font-semibold leading-tight sm:text-2xl">
          {collection.title}
        </h3>
        <div className="mt-2 border-t border-white/10 pt-2 font-meta text-[11px] text-muted-foreground">
          {owner ? `@${owner} · ` : ''}
          {files} fich. ·{' '}
          {formatDistanceToNow(new Date(collection.updated_at), {
            addSuffix: false,
            locale: fr,
          })}
        </div>
      </div>
    </Link>
  )
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card px-6 py-16 text-center">
      <span className="inline-flex size-12 items-center justify-center rounded-xl bg-primary-soft text-primary">
        <BookMarked className="size-6" />
      </span>
      <h2 className="mt-4 text-lg font-semibold">Ton premier cours t’attend</h2>
      <p className="mt-2 max-w-sm text-sm text-muted-foreground">
        Crée une collection pour ranger tes PDF, images et notes. Tu les
        retrouveras sur n’importe quel appareil.
      </p>
      <div className="mt-6">
        <NewCollectionDialog />
      </div>
    </div>
  )
}

function NewCollectionDialog({ trigger }) {
  const [open, setOpen] = useState(false)
  const { data: subjects } = useSubjects()
  const create = useCreateCollection()

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [subjectId, setSubjectId] = useState('')
  const [visibility, setVisibility] = useState('public')

  const reset = () => {
    setTitle('')
    setDescription('')
    setSubjectId('')
    setVisibility('public')
  }

  const onSubmit = async (e) => {
    e.preventDefault()
    if (!title.trim()) return
    try {
      await create.mutateAsync({
        title: title.trim(),
        description,
        subject_id: subjectId,
        visibility,
      })
      toast.success('Collection créée ✦')
      reset()
      setOpen(false)
    } catch (err) {
      toast.error(friendlyError(err, 'Erreur lors de la création.'))
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button className="glow-primary">
            <Plus className="size-4" /> Nouvelle collection
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Nouvelle collection</DialogTitle>
          <DialogDescription>
            Un dépôt pour ranger tes cours. Tu pourras y ajouter dossiers,
            fichiers et notes.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="title">Titre</Label>
            <Input
              id="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Algo & structures de données"
              autoFocus
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="desc">
              Description <span className="text-muted-foreground">(optionnel)</span>
            </Label>
            <Textarea
              id="desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ce que contient cette collection…"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="subject">Matière</Label>
              <select
                id="subject"
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="">—</option>
                {subjects?.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="visibility">Visibilité</Label>
              <select
                id="visibility"
                value={visibility}
                onChange={(e) => setVisibility(e.target.value)}
                className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="public">Public (toute l’école)</option>
                <option value="private">Privé (moi seul)</option>
              </select>
            </div>
          </div>

          <DialogFooter>
            <Button type="submit" disabled={create.isPending || !title.trim()}>
              {create.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                'Créer'
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
