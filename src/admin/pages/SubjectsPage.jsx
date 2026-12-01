import { useState } from 'react'
import { toast } from 'sonner'
import { Pencil, Plus, Shapes, Trash2 } from 'lucide-react'
import { friendlyError } from '@/lib/errors'
import { useAdminSubjects, useDeleteSubject, useUpsertSubject } from '@/lib/queries/admin'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  EmptyState,
  ErrorState,
  PageHeader,
  RowsSkeleton,
} from '@/admin/components/ui'
import { fmtInt } from '@/admin/lib/format'
import { cn } from '@/lib/utils'

const SWATCHES = ['#2dbe8a', '#e8a33d', '#5aa0e8', '#b889e0', '#e87a73', '#4fb8c4', '#c9b458', '#8a8f98']

export default function SubjectsPage() {
  const { data, isLoading, error, refetch } = useAdminSubjects()
  const [editing, setEditing] = useState(null) // null | {} (nouvelle) | subject
  const [deleting, setDeleting] = useState(null)

  return (
    <>
      <PageHeader
        title="Matières"
        description="Les matières que les membres choisissent pour classer leurs cours."
        actions={
          <Button onClick={() => setEditing({})}>
            <Plus /> Nouvelle matière
          </Button>
        }
      />

      {error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : isLoading ? (
        <RowsSkeleton />
      ) : !data?.length ? (
        <EmptyState icon={Shapes} title="Aucune matière">
          Crée la première matière pour que les membres puissent classer leurs cours.
        </EmptyState>
      ) : (
        <div className="overflow-hidden rounded-[18px] border border-border bg-card">
          <ul className="divide-y divide-border">
            {data.map((s) => (
              <li key={s.id} className="flex items-center gap-3 px-4 py-3 hover:bg-card-2">
                <span
                  className="size-3 shrink-0 rounded-full"
                  style={{ background: s.color || 'var(--muted-foreground-2)' }}
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{s.name}</p>
                  {s.code && <p className="font-meta text-xs text-muted-foreground-2">{s.code}</p>}
                </div>
                <span className="text-sm text-muted-foreground tabular-nums">
                  {fmtInt(s.usage)} cours
                </span>
                <button
                  type="button"
                  onClick={() => setEditing(s)}
                  aria-label={`Modifier ${s.name}`}
                  className="inline-flex size-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground"
                >
                  <Pencil className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setDeleting(s)}
                  aria-label={`Supprimer ${s.name}`}
                  className="inline-flex size-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                >
                  <Trash2 className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <SubjectDialog subject={editing} onClose={() => setEditing(null)} />
      <DeleteSubjectDialog subject={deleting} subjects={data ?? []} onClose={() => setDeleting(null)} />
    </>
  )
}

function SubjectDialog({ subject, onClose }) {
  const upsert = useUpsertSubject()
  const [form, setForm] = useState(null)
  const isNew = subject && !subject.id
  const f = form ?? { name: subject?.name ?? '', code: subject?.code ?? '', color: subject?.color ?? SWATCHES[0] }
  const input =
    'mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50'

  const close = () => {
    setForm(null)
    onClose()
  }

  const save = async () => {
    try {
      await upsert.mutateAsync({ id: subject.id, ...f })
      toast.success(isNew ? 'Matière créée.' : 'Matière modifiée.')
      close()
    } catch (err) {
      toast.error(friendlyError(err, 'Enregistrement impossible.'))
    }
  }

  return (
    <Dialog open={!!subject} onOpenChange={(o) => !o && close()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isNew ? 'Nouvelle matière' : 'Modifier la matière'}</DialogTitle>
          <DialogDescription>Le code court s’affiche sur les cartes de cours.</DialogDescription>
        </DialogHeader>
        <label className="text-sm font-medium">
          Nom
          <input className={input} value={f.name} onChange={(e) => setForm({ ...f, name: e.target.value })} maxLength={60} placeholder="Algorithmique" />
        </label>
        <label className="text-sm font-medium">
          Code
          <input className={`${input} font-meta uppercase`} value={f.code} onChange={(e) => setForm({ ...f, code: e.target.value })} maxLength={10} placeholder="ALGO" />
        </label>
        <fieldset>
          <legend className="text-sm font-medium">Couleur</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {SWATCHES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setForm({ ...f, color: c })}
                aria-label={`Couleur ${c}`}
                aria-pressed={f.color === c}
                className={cn(
                  'size-8 rounded-full ring-offset-2 ring-offset-background transition-shadow',
                  f.color === c && 'ring-2 ring-foreground',
                )}
                style={{ background: c }}
              />
            ))}
          </div>
        </fieldset>
        <DialogFooter>
          <Button variant="ghost" onClick={close}>
            Annuler
          </Button>
          <Button onClick={save} disabled={!f.name.trim() || upsert.isPending}>
            {isNew ? 'Créer la matière' : 'Enregistrer'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function DeleteSubjectDialog({ subject, subjects, onClose }) {
  const del = useDeleteSubject()
  const [target, setTarget] = useState('')
  const used = subject?.usage > 0
  const others = subjects.filter((s) => s.id !== subject?.id)

  const run = async () => {
    try {
      await del.mutateAsync({ id: subject.id, reassignTo: used ? target : null })
      toast.success('Matière supprimée.')
      setTarget('')
      onClose()
    } catch (err) {
      toast.error(friendlyError(err, 'Suppression impossible.'))
    }
  }

  return (
    <Dialog
      open={!!subject}
      onOpenChange={(o) => {
        if (!o) {
          setTarget('')
          onClose()
        }
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Supprimer « {subject?.name} » ?</DialogTitle>
          <DialogDescription>
            {used
              ? `${subject.usage} cours utilisent cette matière. Choisis la matière qui la remplace.`
              : 'Aucun cours n’utilise cette matière.'}
          </DialogDescription>
        </DialogHeader>
        {used && (
          <select
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
            aria-label="Matière de remplacement"
          >
            <option value="">Choisir une matière…</option>
            {others.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Annuler
          </Button>
          <Button variant="destructive" onClick={run} disabled={(used && !target) || del.isPending}>
            Supprimer la matière
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
