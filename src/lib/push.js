// Abonnement aux notifications Web Push (côté client).
// La clé publique VAPID est injectée à la build (sûre à exposer) ; la clé
// privée reste un secret Supabase utilisé par l'Edge Function `send-push`.
import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { friendlyError } from '@/lib/errors'

const VAPID_PUBLIC = import.meta.env.VITE_VAPID_PUBLIC_KEY

/** Le navigateur supporte-t-il le Web Push, et la clé est-elle configurée ? */
export function pushSupported() {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window &&
    Boolean(VAPID_PUBLIC)
  )
}

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(base64)
  const out = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i)
  return out
}

/** Enregistre le service worker (idempotent). */
export async function registerPushSW() {
  if (!('serviceWorker' in navigator)) return null
  try {
    return await navigator.serviceWorker.register('/sw.js', { scope: '/' })
  } catch {
    return null
  }
}

/** État courant sur CET appareil : 'unsupported' | 'denied' | 'enabled' | 'disabled'. */
export async function getPushState() {
  if (!pushSupported()) return 'unsupported'
  if (Notification.permission === 'denied') return 'denied'
  const reg = await navigator.serviceWorker.getRegistration()
  const sub = reg ? await reg.pushManager.getSubscription() : null
  return sub ? 'enabled' : 'disabled'
}

/** Demande la permission, s'abonne et enregistre l'abonnement côté serveur. */
export async function enablePush() {
  if (!pushSupported()) throw new Error('unsupported')

  const permission = await Notification.requestPermission()
  if (permission !== 'granted') throw new Error('denied')

  const reg =
    (await navigator.serviceWorker.getRegistration()) || (await registerPushSW())
  if (!reg) throw new Error('sw-failed')
  await navigator.serviceWorker.ready

  let sub = await reg.pushManager.getSubscription()
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC),
    })
  }

  const json = sub.toJSON()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error('no-user')

  const { error } = await supabase.from('push_subscriptions').upsert(
    {
      user_id: user.id,
      endpoint: json.endpoint,
      p256dh: json.keys.p256dh,
      auth: json.keys.auth,
      user_agent: navigator.userAgent.slice(0, 300),
    },
    { onConflict: 'endpoint' },
  )
  if (error) throw error
  return 'enabled'
}

/** Se désabonne sur cet appareil et retire l'abonnement côté serveur. */
export async function disablePush() {
  const reg = await navigator.serviceWorker.getRegistration()
  const sub = reg ? await reg.pushManager.getSubscription() : null
  if (sub) {
    const { endpoint } = sub
    await sub.unsubscribe().catch(() => {})
    await supabase.from('push_subscriptions').delete().eq('endpoint', endpoint)
  }
  return 'disabled'
}

/**
 * État push de CET appareil + actions, avec les toasts de retour.
 * state : 'loading' | 'unsupported' | 'denied' | 'enabled' | 'disabled'
 */
export function usePushDevice() {
  const [state, setState] = useState('loading')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true
    getPushState().then((s) => alive && setState(s))
    return () => {
      alive = false
    }
  }, [])

  const run = useCallback(async (action) => {
    setBusy(true)
    try {
      if (action === 'disable') {
        setState(await disablePush())
        toast.success('Notifications désactivées sur cet appareil')
      } else {
        setState(await enablePush())
        toast.success('Notifications activées sur cet appareil ✦')
      }
    } catch (err) {
      if (err?.message === 'denied') {
        toast.error('Autorise les notifications dans ton navigateur pour les recevoir.')
      } else {
        toast.error(friendlyError(err, 'Impossible d’activer les notifications.'))
      }
      setState(await getPushState())
    } finally {
      setBusy(false)
    }
  }, [])

  return {
    state,
    busy,
    enable: () => run('enable'),
    disable: () => run('disable'),
  }
}
