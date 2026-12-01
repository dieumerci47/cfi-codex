import { useState } from 'react'
import { toast } from 'sonner'
import { Megaphone, Send } from 'lucide-react'
import { friendlyError } from '@/lib/errors'
import { useAnnouncements, useBroadcast, usePromos } from '@/lib/queries/admin'
import { useConfirm } from '@/components/ConfirmProvider'
import { Button } from '@/components/ui/button'
import { UserAvatar } from '@/components/social/UserAvatar'
import {
  EmptyState,
  ErrorState,
  PageHeader,
  Panel,
  Pills,
  RowsSkeleton,
  Tag,
} from '@/admin/components/ui'
import { fmtDateTime, fmtInt } from '@/admin/lib/format'

export default function AnnouncementsPage() {
  const { data, isLoading, error, refetch } = useAnnouncements()
  const { data: promos } = usePromos()
  const broadcast = useBroadcast()
  const confirm = useConfirm()
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [audience, setAudience] = useState('all')
  const [promo, setPromo] = useState('')

  const target =
    audience === 'all' ? 'tous les membres' : promo ? `la promo ${promo}` : null
  const canSend = title.trim().length >= 2 && (audience === 'all' || promo)

  const send = async (e) => {
    e.preventDefault()
    const ok = await confirm({
      title: `Envoyer l’annonce à ${target} ?`,
      description:
        'Chaque destinataire reçoit une notification dans l’app et sur ses appareils abonnés. Un envoi ne peut pas être annulé.',
      confirmLabel: 'Envoyer l’annonce',
      destructive: false,
    })
    if (!ok) return
    try {
      const res = await broadcast.mutateAsync({ title, body, audience, promo })
      toast.success(`Annonce envoyée à ${fmtInt(res.sent_count)} membre${res.sent_count > 1 ? 's' : ''}.`)
      setTitle('')
      setBody('')
    } catch (err) {
      toast.error(friendlyError(err, 'Envoi impossible.'))
    }
  }

  const input =
    'mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50'

  return (
    <>
      <PageHeader
        title="Annonces"
        description="Écris à toute l’école ou à une promo. Le message arrive en notification, y compris sur téléphone."
      />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
        <Panel title="Nouvelle annonce" className="xl:col-span-2">
          <form onSubmit={send} className="space-y-3">
            <label className="block text-sm font-medium">
              Titre
              <input
                className={input}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={120}
                placeholder="Examens de fin de semestre"
              />
            </label>
            <label className="block text-sm font-medium">
              Message
              <textarea
                className={`${input} resize-none`}
                rows={5}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                maxLength={2000}
                placeholder="Les sujets des années précédentes sont dans la bibliothèque…"
              />
              <span className="mt-1 block text-right text-xs text-muted-foreground-2 tabular-nums">{body.length} / 2000</span>
            </label>
            <div>
              <p className="mb-1.5 text-sm font-medium">Destinataires</p>
              <Pills
                label="Destinataires"
                value={audience}
                onChange={setAudience}
                options={[
                  { value: 'all', label: 'Toute l’école' },
                  { value: 'promo', label: 'Une promo' },
                ]}
              />
              {audience === 'promo' && (
                <select
                  value={promo}
                  onChange={(e) => setPromo(e.target.value)}
                  className={input}
                  aria-label="Promo destinataire"
                >
                  <option value="">Choisir une promo…</option>
                  {(promos ?? []).map((p) => (
                    <option key={p.promo} value={p.promo}>
                      {p.promo} ({p.count} membres)
                    </option>
                  ))}
                </select>
              )}
            </div>
            <Button type="submit" className="w-full" disabled={!canSend || broadcast.isPending}>
              <Send /> {broadcast.isPending ? 'Envoi…' : 'Envoyer l’annonce'}
            </Button>
          </form>
        </Panel>

        <Panel title="Annonces envoyées" className="xl:col-span-3">
          {error ? (
            <ErrorState error={error} onRetry={refetch} />
          ) : isLoading ? (
            <RowsSkeleton rows={4} />
          ) : !data?.length ? (
            <EmptyState icon={Megaphone} title="Aucune annonce pour l’instant">
              Ta première annonce apparaîtra ici avec le nombre de destinataires.
            </EmptyState>
          ) : (
            <ul className="divide-y divide-border">
              {data.map((a) => (
                <li key={a.id} className="py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold">{a.title}</p>
                    <Tag tone="primary">{a.audience === 'all' ? 'Toute l’école' : `Promo ${a.promo}`}</Tag>
                  </div>
                  {a.body && <p className="mt-1 max-w-[70ch] text-sm whitespace-pre-wrap text-foreground-soft">{a.body}</p>}
                  <p className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground-2">
                    <UserAvatar profile={a.author} className="size-4" />
                    {a.author?.username ? `@${a.author.username}` : 'Admin supprimé'}, {fmtDateTime(a.created_at)} —{' '}
                    {fmtInt(a.sent_count)} destinataire{a.sent_count > 1 ? 's' : ''}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  )
}
