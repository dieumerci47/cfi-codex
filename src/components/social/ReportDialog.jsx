import { createContext, useCallback, useContext, useState } from 'react'
import { Flag } from 'lucide-react'
import { toast } from 'sonner'
import { friendlyError } from '@/lib/errors'
import { useReportContent } from '@/lib/queries/reports'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

const REASONS = [
  'Spam ou publicité',
  'Harcèlement ou insulte',
  'Contenu inapproprié',
  'Fausse information',
  'Droits d’auteur',
  'Autre',
]

const NOUN = {
  post: 'cette publication',
  comment: 'ce commentaire',
  collection: 'ce cours',
  resource: 'ce fichier',
  profile: 'ce profil',
  status: 'ce statut',
  message: 'ce message',
}

const ReportContext = createContext(null)

/**
 * Une seule boîte « Signaler » montée à la racine. Usage :
 * `const report = useReport(); report({ type: 'post', id })`.
 */
export function ReportProvider({ children }) {
  const [target, setTarget] = useState(null)
  const [reason, setReason] = useState('')
  const [details, setDetails] = useState('')
  const mutation = useReportContent()

  const open = useCallback((t) => {
    setReason('')
    setDetails('')
    setTarget(t)
  }, [])

  const submit = async () => {
    try {
      await mutation.mutateAsync({ type: target.type, id: target.id, reason, details })
      toast.success('Merci, ton signalement a été envoyé à l’équipe.')
      setTarget(null)
    } catch (err) {
      toast.error(friendlyError(err, 'Signalement impossible pour le moment.'))
    }
  }

  return (
    <ReportContext.Provider value={open}>
      {children}
      <Dialog open={!!target} onOpenChange={(o) => !o && setTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Signaler {NOUN[target?.type] ?? 'ce contenu'}</DialogTitle>
            <DialogDescription>
              {target?.type === 'message'
                ? 'Seul ce message sera visible par l’équipe de modération, pas le reste de la conversation.'
                : 'L’équipe de l’école examinera ton signalement. L’auteur ne saura pas que c’est toi.'}
            </DialogDescription>
          </DialogHeader>
          <div role="radiogroup" aria-label="Motif" className="flex flex-wrap gap-1.5">
            {REASONS.map((r) => (
              <button
                key={r}
                type="button"
                role="radio"
                aria-checked={reason === r}
                onClick={() => setReason(r)}
                className={cn(
                  'h-9 rounded-full border px-3.5 text-sm transition-colors',
                  reason === r
                    ? 'border-primary-line bg-primary-soft text-primary'
                    : 'border-border text-muted-foreground hover:text-foreground',
                )}
              >
                {r}
              </button>
            ))}
          </div>
          <label className="text-sm font-medium" htmlFor="report-details">
            Précisions <span className="font-normal text-muted-foreground">(facultatif)</span>
          </label>
          <textarea
            id="report-details"
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            rows={3}
            maxLength={1000}
            className="w-full resize-none rounded-xl border border-border bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setTarget(null)}>
              Annuler
            </Button>
            <Button onClick={submit} disabled={!reason || mutation.isPending}>
              <Flag /> Envoyer le signalement
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ReportContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useReport() {
  const ctx = useContext(ReportContext)
  return ctx ?? (() => {})
}
