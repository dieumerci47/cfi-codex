// Edge Function `cleanup-worker` — vide les files de nettoyage remplies par la
// base (migration 20261203000001) :
//   • private.storage_trash     → fichiers effacés par l'API Storage (le seul
//                                 moyen de supprimer vraiment un fichier) ;
//   • private.analytics_erasure → données PostHog des comptes supprimés.
//
// Appelée toutes les 10 min par pg_cron (en-tête x-cleanup-secret, comparé au
// secret `cleanup_worker_secret` du Vault), seulement s'il y a du travail.
//
// Secrets (Supabase > Edge Functions > Secrets) :
//   POSTHOG_PERSONAL_API_KEY  clé personnelle PostHog, scope « person:write ».
//                             Sans elle, les effacements restent en file
//                             et partent dès qu'elle est ajoutée.
//   POSTHOG_PROJECT_ID        optionnel (défaut : projet Cirasphère).
//   POSTHOG_API_HOST          optionnel (défaut : https://eu.posthog.com).
// SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont injectés automatiquement.
import { createClient } from 'npm:@supabase/supabase-js@2'

const admin = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
)

const PH_KEY = Deno.env.get('POSTHOG_PERSONAL_API_KEY') ?? ''
const PH_PROJECT = Deno.env.get('POSTHOG_PROJECT_ID') ?? '371728'
const PH_HOST = Deno.env.get('POSTHOG_API_HOST') ?? 'https://eu.posthog.com'

type FileJob = { id: number; bucket: string; path: string }
type EraseJob = { id: number; user_id: string }

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })

/** Efface les fichiers par l'API Storage, bucket par bucket. */
async function removeFiles(jobs: FileJob[]) {
  const done: number[] = []
  const failed: string[] = []
  const byBucket = new Map<string, FileJob[]>()
  for (const j of jobs) byBucket.set(j.bucket, [...(byBucket.get(j.bucket) ?? []), j])

  for (const [bucket, list] of byBucket) {
    // remove() ignore les chemins déjà absents : rejouer est sans risque.
    const { error } = await admin.storage.from(bucket).remove(list.map((j) => j.path))
    if (error) failed.push(`${bucket}: ${error.message}`)
    else done.push(...list.map((j) => j.id))
  }
  return { done, failed }
}

/** Demande à PostHog d'effacer les personnes (et leurs événements). */
async function erasePersons(jobs: EraseJob[]) {
  if (!jobs.length) return { done: [] as number[] }

  const res = await fetch(`${PH_HOST}/api/projects/${PH_PROJECT}/persons/bulk_delete/`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${PH_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      distinct_ids: jobs.map((j) => j.user_id),
      delete_events: true,
      delete_recordings: true,
    }),
  })
  if (!res.ok) {
    return { done: [] as number[], error: `PostHog ${res.status}` }
  }
  const out = await res.json().catch(() => ({}))
  // 202 : suppression mise en file chez PostHog. Les erreurs éventuelles
  // arrivent dans deletion_errors : on garde alors tout en file pour réessayer.
  if (Array.isArray(out.deletion_errors) && out.deletion_errors.length) {
    return { done: [] as number[], error: 'deletion_errors' }
  }
  return { done: jobs.map((j) => j.id) }
}

Deno.serve(async (req) => {
  const secret = req.headers.get('x-cleanup-secret') ?? ''
  if (!secret) return json({ error: 'unauthorized' }, 401)
  const { data: ok } = await admin.rpc('cleanup_auth', { p_secret: secret })
  if (ok !== true) return json({ error: 'unauthorized' }, 401)

  const { data, error } = await admin.rpc('cleanup_claim', {
    p_limit: 500,
    p_erasures: Boolean(PH_KEY),
  })
  if (error) return json({ error: error.message }, 500)

  const files = (data?.files ?? []) as FileJob[]
  const erasures = (data?.erasures ?? []) as EraseJob[]

  const f = await removeFiles(files)
  const e = await erasePersons(erasures)

  await admin.rpc('cleanup_done', {
    p_file_ids: f.done,
    p_erasure_ids: e.done,
  })

  return json({
    files: { claimed: files.length, removed: f.done.length, failed: f.failed },
    erasures: {
      claimed: erasures.length,
      sent: e.done.length,
      posthog_key: Boolean(PH_KEY),
      error: 'error' in e ? e.error : undefined,
    },
  })
})
