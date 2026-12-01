import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import {
  ArrowLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  File,
  FileText,
  Folder,
  FolderOpen,
  Pencil,
  Pin,
  PinOff,
  Trash2,
} from 'lucide-react'
import { friendlyError } from '@/lib/errors'
import { coverColor } from '@/lib/cover'
import { downloadResource, downloadTreeZip } from '@/lib/download'
import { useSubjects } from '@/lib/queries/collections'
import {
  useAdminCollection,
  useAdminDeleteResource,
  useAdminUpdateCollection,
} from '@/lib/queries/admin'
import { useConfirm } from '@/components/ConfirmProvider'
import { ResourceViewer } from '@/components/ResourceViewer'
import { UserAvatar } from '@/components/social/UserAvatar'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useCollectionActions } from '@/admin/components/collectionActions'
import {
  EmptyState,
  ErrorState,
  Meta,
  Panel,
  RowsSkeleton,
  Tag,
} from '@/admin/components/ui'
import { fmtBytes, fmtDate, fmtInt } from '@/admin/lib/format'
import { cn } from '@/lib/utils'

export default function CollectionAdminDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { data, isLoading, error, refetch } = useAdminCollection(id)
  const actions = useCollectionActions({ afterDelete: () => navigate('/admin/collections') })
  const [editing, setEditing] = useState(false)
  const [zipping, setZipping] = useState(false)

  if (error) return <ErrorState error={error} onRetry={refetch} />
  if (isLoading) return <RowsSkeleton rows={8} />
  if (!data?.collection)
    return (
      <EmptyState icon={FolderOpen} title="Ce cours n’existe plus">
        Il a peut-être été supprimé.{' '}
        <Link to="/admin/collections" className="text-primary">
          Retour aux cours
        </Link>
      </EmptyState>
    )

  const c = data.collection
  const files = data.resources.filter((r) => r.kind === 'file')
  const bytes = files.reduce((s, r) => s + Number(r.size_bytes ?? 0), 0)

  const zip = async () => {
    setZipping(true)
    try {
      await downloadTreeZip(c.title, data.resources)
    } catch (err) {
      toast.error(friendlyError(err, 'Téléchargement impossible.'))
    } finally {
      setZipping(false)
    }
  }

  return (
    <div className="space-y-5">
      <Link to="/admin/collections" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Tous les cours
      </Link>

      <section className="relative overflow-hidden rounded-[18px] border border-border bg-card p-5">
        <span className="absolute inset-y-0 left-0 w-1.5" style={{ background: coverColor(c.id) }} aria-hidden="true" />
        <div className="flex flex-col gap-3 pl-2 sm:flex-row sm:items-start">
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-2xl font-semibold tracking-tight">{c.title}</h1>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {c.subject ? `${c.subject.name}${c.subject.code ? ` (${c.subject.code})` : ''}` : 'Sans matière'}
            </p>
            {c.description && <p className="mt-2 max-w-[62ch] text-sm text-foreground-soft">{c.description}</p>}
            <div className="mt-3 flex flex-wrap gap-1">
              <Tag tone={c.visibility === 'public' ? 'primary' : 'neutral'}>{c.visibility === 'public' ? 'Public' : 'Privé'}</Tag>
              {c.is_featured && <Tag tone="ember">En avant</Tag>}
            </div>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2 pl-2">
          <Button variant="outline" size="sm" asChild>
            <Link to={`/app/collections/${c.id}`}>
              <ExternalLink /> Voir dans l’app
            </Link>
          </Button>
          <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
            <Pencil /> Modifier
          </Button>
          <Button variant="outline" size="sm" onClick={() => actions.toggleVisibility(c)}>
            {c.visibility === 'public' ? <EyeOff /> : <Eye />}
            {c.visibility === 'public' ? 'Rendre privé' : 'Rendre public'}
          </Button>
          <Button variant="outline" size="sm" onClick={() => actions.toggleFeatured(c)}>
            {c.is_featured ? <PinOff /> : <Pin />}
            {c.is_featured ? 'Retirer de la mise en avant' : 'Mettre en avant'}
          </Button>
          <Button variant="outline" size="sm" onClick={zip} disabled={zipping || data.resources.length === 0}>
            <Download /> {zipping ? 'Préparation…' : 'Télécharger (.zip)'}
          </Button>
          <Button variant="destructive" size="sm" onClick={() => actions.remove(c)}>
            <Trash2 /> Supprimer le cours
          </Button>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Panel title="Fichiers" className="xl:col-span-2">
          {data.resources.length === 0 ? (
            <p className="py-6 text-sm text-muted-foreground">Ce cours est vide.</p>
          ) : (
            <Explorer resources={data.resources} />
          )}
        </Panel>
        <div className="space-y-4">
          <Panel title="Informations">
            <dl className="divide-y divide-border">
              <Meta label="Auteur">
                <Link to={`/admin/users/${c.owner?.id}`} className="text-primary">
                  @{c.owner?.username}
                </Link>
              </Meta>
              <Meta label="Créé le">{fmtDate(c.created_at)}</Meta>
              <Meta label="Modifié le">{fmtDate(c.updated_at)}</Meta>
              <Meta label="Fichiers">{fmtInt(files.length)}</Meta>
              <Meta label="Volume">{fmtBytes(bytes)}</Meta>
            </dl>
          </Panel>
          <Panel title={`Membres (${data.members.length})`}>
            {data.members.length === 0 ? (
              <p className="text-sm text-muted-foreground">Seul l’auteur a accès en écriture.</p>
            ) : (
              <ul className="space-y-2">
                {data.members.map((m) => (
                  <li key={m.user?.id}>
                    <Link to={`/admin/users/${m.user?.id}`} className="flex items-center gap-2 text-sm">
                      <UserAvatar profile={m.user} className="size-7" />
                      <span className="min-w-0 flex-1 truncate">{m.user?.full_name || m.user?.username}</span>
                      <Tag>{m.role === 'editor' ? 'Éditeur' : 'Abonné'}</Tag>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>

      <EditCollectionDialog open={editing} onOpenChange={setEditing} collection={c} />
    </div>
  )
}

/** Explorateur en arbre : dossiers dépliables, aperçu, téléchargement, suppression. */
function Explorer({ resources }) {
  const [open, setOpen] = useState(() => new Set())
  const [viewing, setViewing] = useState(null)
  const del = useAdminDeleteResource()
  const confirm = useConfirm()

  const children = useMemo(() => {
    const m = new Map()
    for (const r of resources) {
      const k = r.parent_id ?? 'root'
      if (!m.has(k)) m.set(k, [])
      m.get(k).push(r)
    }
    for (const list of m.values())
      list.sort((a, b) => (a.kind === 'folder') === (b.kind === 'folder') ? a.name.localeCompare(b.name) : a.kind === 'folder' ? -1 : 1)
    return m
  }, [resources])

  const toggle = (id) =>
    setOpen((s) => {
      const n = new Set(s)
      n.has(id) ? n.delete(id) : n.add(id)
      return n
    })

  const remove = async (r) => {
    const ok = await confirm({
      title: `Supprimer « ${r.name} » ?`,
      description:
        r.kind === 'folder'
          ? 'Le dossier et tout son contenu seront effacés. Cette action est irréversible.'
          : 'Le fichier sera effacé pour tous les membres. Cette action est irréversible.',
      confirmLabel: 'Supprimer',
    })
    if (!ok) return
    try {
      await del.mutateAsync({ id: r.id })
      toast.success('Supprimé.')
    } catch (err) {
      toast.error(friendlyError(err, 'Suppression impossible.'))
    }
  }

  const download = async (r) => {
    try {
      await downloadResource(r, resources)
    } catch (err) {
      toast.error(friendlyError(err, 'Téléchargement impossible.'))
    }
  }

  const renderLevel = (pid, depth) =>
    (children.get(pid) ?? []).map((r) => {
      const isFolder = r.kind === 'folder'
      const expanded = open.has(r.id)
      const Icon = isFolder ? (expanded ? FolderOpen : Folder) : r.kind === 'note' ? FileText : File
      return (
        <li key={r.id}>
          <div
            className="group flex h-10 items-center gap-2 rounded-lg pr-1 hover:bg-card-2"
            style={{ paddingLeft: 8 + depth * 18 }}
          >
            <button
              type="button"
              onClick={() => (isFolder ? toggle(r.id) : setViewing(r))}
              className="flex min-w-0 flex-1 items-center gap-2 text-left text-sm"
              aria-expanded={isFolder ? expanded : undefined}
            >
              {isFolder ? (
                <ChevronRight className={cn('size-3.5 shrink-0 text-muted-foreground-2 transition-transform', expanded && 'rotate-90')} />
              ) : (
                <span className="w-3.5 shrink-0" />
              )}
              <Icon className={cn('size-4 shrink-0', isFolder ? 'text-primary' : 'text-muted-foreground')} />
              <span className="truncate">{r.name}</span>
            </button>
            {r.kind === 'file' && (
              <span className="hidden text-xs text-muted-foreground-2 tabular-nums sm:inline">{fmtBytes(r.size_bytes)}</span>
            )}
            <button
              type="button"
              onClick={() => download(r)}
              aria-label={`Télécharger ${r.name}`}
              className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:text-foreground"
            >
              <Download className="size-4" />
            </button>
            <button
              type="button"
              onClick={() => remove(r)}
              aria-label={`Supprimer ${r.name}`}
              className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:text-destructive"
            >
              <Trash2 className="size-4" />
            </button>
          </div>
          {isFolder && expanded && <ul>{renderLevel(r.id, depth + 1)}</ul>}
        </li>
      )
    })

  return (
    <>
      <ul className="-mx-2">{renderLevel('root', 0)}</ul>
      <ResourceViewer resource={viewing} open={!!viewing} onOpenChange={(o) => !o && setViewing(null)} />
    </>
  )
}

function EditCollectionDialog({ open, onOpenChange, collection }) {
  const { data: subjects } = useSubjects()
  const update = useAdminUpdateCollection()
  const [form, setForm] = useState(null)
  const f = form ?? {
    title: collection.title ?? '',
    description: collection.description ?? '',
    subject_id: collection.subject_id ?? '',
  }
  const set = (k) => (e) => setForm({ ...f, [k]: e.target.value })
  const input =
    'mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50'

  const save = async () => {
    try {
      await update.mutateAsync({ id: collection.id, ...f })
      toast.success('Cours modifié.')
      setForm(null)
      onOpenChange(false)
    } catch (err) {
      toast.error(friendlyError(err, 'Modification impossible.'))
    }
  }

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
          <DialogTitle>Modifier le cours</DialogTitle>
          <DialogDescription>Corrige le titre, la description ou la matière.</DialogDescription>
        </DialogHeader>
        <label className="text-sm font-medium">
          Titre
          <input className={input} value={f.title} onChange={set('title')} maxLength={120} />
        </label>
        <label className="text-sm font-medium">
          Matière
          <select className={input} value={f.subject_id ?? ''} onChange={set('subject_id')}>
            <option value="">Sans matière</option>
            {(subjects ?? []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium">
          Description
          <textarea className={`${input} resize-none`} rows={3} value={f.description} onChange={set('description')} maxLength={1000} />
        </label>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Annuler
          </Button>
          <Button onClick={save} disabled={!f.title.trim() || update.isPending}>
            Enregistrer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
