// Edge Function `send-push` — envoie une notification Web Push aux appareils
// abonnés d'un utilisateur, déclenchée par un trigger DB sur `notifications`.
//
// Secrets attendus (Supabase > Edge Functions > Secrets) :
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, PUSH_WEBHOOK_SECRET
// SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont injectés automatiquement.
import webpush from 'npm:web-push@3.6.7'
import { createClient } from 'npm:@supabase/supabase-js@2'

const VAPID_PUBLIC = Deno.env.get('VAPID_PUBLIC_KEY') ?? ''
const VAPID_PRIVATE = Deno.env.get('VAPID_PRIVATE_KEY') ?? ''
const VAPID_SUBJECT = Deno.env.get('VAPID_SUBJECT') ?? 'mailto:contact@cirasphere.app'
const WEBHOOK_SECRET = Deno.env.get('PUSH_WEBHOOK_SECRET') ?? ''

// Seuls les vrais services de push des navigateurs sont contactés
// (empêche d'utiliser la fonction pour POSTer vers une URL arbitraire).
const PUSH_HOST =
  /^https:\/\/(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.notify\.windows\.com|web\.push\.apple\.com|[a-z0-9.-]+\.push\.apple\.com)\//

webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC, VAPID_PRIVATE)

const admin = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
)

function destOf(n: Record<string, unknown>, actorUsername?: string) {
  switch (n.type) {
    case 'follow':
      return actorUsername ? `/app/u/${actorUsername}` : '/app/explore'
    case 'like':
      return n.post_id ? `/app?post=${n.post_id}` : '/app'
    case 'comment':
      return n.post_id
        ? `/app?post=${n.post_id}${n.comment_id ? `&c=${n.comment_id}` : ''}`
        : '/app'
    case 'collection_invite':
      return n.collection_id
        ? `/app/collections/${n.collection_id}`
        : '/app/collections'
    case 'collection_change':
      return n.collection_id
        ? `/app/collections/${n.collection_id}${
            n.resource_id ? `?focus=${n.resource_id}` : ''
          }`
        : '/app/collections'
    case 'announcement':
      return '/app/notifications'
    case 'verified':
      return '/app/me'
    default:
      return '/app/notifications'
  }
}

function bodyFor(type: string, name: string, coll?: string, res?: string) {
  switch (type) {
    case 'follow':
      return `${name} a commencé à te suivre`
    case 'like':
      return `${name} a aimé ta publication`
    case 'comment':
      return `${name} a commenté ta publication`
    case 'collection_invite':
      return `${name} t'a ajouté comme éditeur${coll ? ` de « ${coll} »` : ''}`
    case 'collection_change':
      return `${name} a modifié ${res ? `« ${res} »` : 'un fichier'}${
        coll ? ` dans « ${coll} »` : ''
      }`
    case 'verified':
      return 'Ton compte est maintenant certifié ✔'
    default:
      return 'Nouvelle notification'
  }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method', { status: 405 })
  if (req.headers.get('x-webhook-secret') !== WEBHOOK_SECRET) {
    return new Response('unauthorized', { status: 401 })
  }

  const payload = await req.json().catch(() => null)
  // Trigger pg_net : { record: <ligne notifications> }. Compat webhook natif aussi.
  const n = payload?.record ?? payload
  if (!n?.user_id || !n?.type) return new Response('bad payload', { status: 400 })

  // Contexte (acteur, collection, ressource) via service role.
  let actorUsername: string | undefined
  let name = 'Quelqu’un'
  if (n.actor_id) {
    const { data: actor } = await admin
      .from('profiles')
      .select('username, full_name')
      .eq('id', n.actor_id)
      .maybeSingle()
    if (actor) {
      actorUsername = actor.username ?? undefined
      name = actor.full_name || (actor.username ? `@${actor.username}` : name)
    }
  }
  let coll: string | undefined
  if (n.collection_id) {
    const { data } = await admin
      .from('collections')
      .select('title')
      .eq('id', n.collection_id)
      .maybeSingle()
    coll = data?.title ?? undefined
  }
  let res: string | undefined
  if (n.resource_id) {
    const { data } = await admin
      .from('resources')
      .select('name')
      .eq('id', n.resource_id)
      .maybeSingle()
    res = data?.name ?? undefined
  }

  // Annonce de l'école : titre + message de l'annonce.
  let title = 'Cirasphère'
  let body = bodyFor(n.type, name, coll, res)
  if (n.type === 'announcement' && n.announcement_id) {
    const { data } = await admin
      .from('announcements')
      .select('title, body')
      .eq('id', n.announcement_id)
      .maybeSingle()
    if (data) {
      title = `Cirasphère · ${data.title}`
      body = (data.body ?? '').slice(0, 180) || 'Nouvelle annonce de l’école'
    }
  }

  const notification = {
    title,
    body,
    url: destOf(n, actorUsername),
    tag: `cirasphere-${n.id ?? n.type}`,
  }

  const { data: subs } = await admin
    .from('push_subscriptions')
    .select('endpoint, p256dh, auth')
    .eq('user_id', n.user_id)

  if (!subs?.length) return new Response(JSON.stringify({ sent: 0 }), { status: 200 })

  const message = JSON.stringify(notification)
  let sent = 0
  await Promise.all(
    subs.filter((s) => PUSH_HOST.test(s.endpoint)).map(async (s) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          message,
        )
        sent += 1
      } catch (err) {
        // Abonnement expiré / révoqué → on le purge.
        const code = (err as { statusCode?: number })?.statusCode
        if (code === 404 || code === 410) {
          await admin.from('push_subscriptions').delete().eq('endpoint', s.endpoint)
        }
      }
    }),
  )

  return new Response(JSON.stringify({ sent }), {
    headers: { 'content-type': 'application/json' },
  })
})
