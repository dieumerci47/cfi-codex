import { useState } from 'react'
import { toast } from 'sonner'
import { friendlyError } from '@/lib/errors'
import { useAdminStats, useAppSettings, useSetSetting, toISODate } from '@/lib/queries/admin'
import { Button } from '@/components/ui/button'
import {
  ErrorState,
  Meta,
  PageHeader,
  Panel,
  RowsSkeleton,
} from '@/admin/components/ui'
import { fmtBytes, fmtDateTime, fmtInt } from '@/admin/lib/format'
import { cn } from '@/lib/utils'

const FLAGS = [
  {
    key: 'feature_posts',
    label: 'Publications',
    help: 'Le fil et la création de publications.',
  },
  {
    key: 'feature_statuses',
    label: 'Statuts',
    help: 'Les statuts éphémères de 24 heures.',
  },
  {
    key: 'feature_messaging',
    label: 'Messagerie',
    help: 'Les conversations privées et de groupe.',
  },
]

export default function SettingsPage() {
  const { data, isLoading, error, refetch } = useAppSettings()
  const set = useSetSetting()
  const today = toISODate(new Date())
  const { data: stats } = useAdminStats(today, today)

  const save = async (key, value, msg) => {
    try {
      await set.mutateAsync({ key, value })
      toast.success(msg)
    } catch (err) {
      toast.error(friendlyError(err, 'Enregistrement impossible.'))
    }
  }

  if (error) return <ErrorState error={error} onRetry={refetch} />
  if (isLoading) return <RowsSkeleton rows={5} />

  const domain = data?.signup_email_domain?.value ?? ''

  return (
    <>
      <PageHeader title="Paramètres" description="Réglages globaux de Cirasphère. Chaque changement est inscrit au journal." />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Panel title="Fonctionnalités">
          <ul className="divide-y divide-border">
            {FLAGS.map((f) => {
              const on = data?.[f.key]?.value !== false
              return (
                <li key={f.key} className="flex items-center gap-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{f.label}</p>
                    <p className="text-xs text-muted-foreground">{f.help}</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={on}
                    aria-label={f.label}
                    disabled={set.isPending}
                    onClick={() =>
                      save(f.key, !on, on ? `${f.label} désactivées.` : `${f.label} activées.`)
                    }
                    className={cn(
                      'relative h-6 w-11 shrink-0 rounded-full transition-colors',
                      on ? 'bg-primary' : 'bg-secondary',
                    )}
                  >
                    <span
                      className={cn(
                        'absolute top-0.5 left-0.5 size-5 rounded-full bg-background shadow transition-transform',
                        on && 'translate-x-5',
                      )}
                    />
                  </button>
                </li>
              )
            })}
          </ul>
          <p className="mt-2 text-xs text-muted-foreground-2">
            Les membres voient le changement au prochain chargement de l’app.
          </p>
        </Panel>

        <Panel title="Inscription">
          <DomainForm
            initial={typeof domain === 'string' ? domain : ''}
            pending={set.isPending}
            onSave={(v) =>
              save(
                'signup_email_domain',
                v,
                v ? `Inscriptions limitées à @${v}.` : 'Inscriptions ouvertes à toutes les adresses.',
              )
            }
          />
          {data?.signup_email_domain?.updated_at && (
            <p className="mt-2 text-xs text-muted-foreground-2">
              Modifié le {fmtDateTime(data.signup_email_domain.updated_at)}
            </p>
          )}
        </Panel>

        <Panel title="Système" className="xl:col-span-2">
          <dl className="grid grid-cols-1 divide-y divide-border sm:grid-cols-2 sm:gap-x-8 sm:divide-y-0">
            <Meta label="Version de l’app">{import.meta.env.VITE_APP_VERSION || 'v2'}</Meta>
            <Meta label="Mode">{import.meta.env.MODE}</Meta>
            <Meta label="Membres">{fmtInt(stats?.users_total)}</Meta>
            <Meta label="Inscriptions inachevées">{fmtInt(stats?.users_pending)}</Meta>
            <Meta label="Cours">{fmtInt(stats?.collections_total)}</Meta>
            <Meta label="Fichiers stockés">
              {fmtInt(stats?.files_total)} ({fmtBytes(stats?.files_bytes)})
            </Meta>
            <Meta label="Comptes bannis">{fmtInt(stats?.banned_count)}</Meta>
            <Meta label="Signalements ouverts">{fmtInt(stats?.reports_open)}</Meta>
          </dl>
        </Panel>
      </div>
    </>
  )
}

function DomainForm({ initial, onSave, pending }) {
  const [v, setV] = useState(initial)
  const clean = v.trim().replace(/^@/, '').toLowerCase()
  const valid = clean === '' || /^[a-z0-9.-]+\.[a-z]{2,}$/.test(clean)
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (valid) onSave(clean)
      }}
    >
      <label className="text-sm font-medium" htmlFor="domain">
        Domaine email autorisé
      </label>
      <p className="text-xs text-muted-foreground">
        Laisse vide pour accepter toutes les adresses. Exemple : cfi-ciras.cg
      </p>
      <div className="mt-2 flex gap-2">
        <div className="flex h-10 flex-1 items-center rounded-xl border border-border bg-background px-3 text-sm focus-within:ring-2 focus-within:ring-ring/50">
          <span className="text-muted-foreground-2">@</span>
          <input
            id="domain"
            value={v}
            onChange={(e) => setV(e.target.value)}
            className="min-w-0 flex-1 bg-transparent outline-none"
            placeholder="toutes les adresses"
          />
        </div>
        <Button type="submit" disabled={!valid || pending || clean === initial}>
          Enregistrer
        </Button>
      </div>
      {!valid && <p className="mt-1 text-xs text-destructive">Ce domaine n’est pas valide.</p>}
    </form>
  )
}
