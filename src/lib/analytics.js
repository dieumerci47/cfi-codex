// Mesure d'audience produit (PostHog, région EU).
//
// Tout passe par ce module : le reste de l'app appelle track(), jamais
// posthog directement. Sans VITE_POSTHOG_KEY, chaque fonction est un no-op
// (rien ne casse en local ni dans une preview non configurée).
//
// Vie privée : on identifie l'étudiant par l'id de son compte uniquement,
// sans email ni nom ; l'IP est anonymisée côté projet PostHog.
import posthog from 'posthog-js'

const KEY = import.meta.env.VITE_POSTHOG_KEY
const HOST = import.meta.env.VITE_POSTHOG_HOST || 'https://eu.i.posthog.com'

export const analyticsEnabled = Boolean(KEY)

if (analyticsEnabled) {
  posthog.init(KEY, {
    api_host: HOST,
    defaults: '2026-08-30',
    // Profil créé seulement après identify() (pas pour les visiteurs anonymes).
    person_profiles: 'identified_only',
    capture_exceptions: {
      capture_unhandled_errors: true,
      capture_unhandled_rejections: true,
      capture_console_errors: false,
    },
  })
} else if (import.meta.env.DEV) {
  console.info('[analytics] VITE_POSTHOG_KEY absent : mesure désactivée.')
}

/** Enregistre un événement produit (no-op si PostHog n'est pas configuré). */
export function track(event, properties) {
  if (!analyticsEnabled) return
  try {
    posthog.capture(event, properties)
  } catch {
    // La mesure ne doit jamais casser une action de l'utilisateur.
  }
}

/** Rattache les événements suivants au compte (id seulement, sans email). */
export function identifyUser(userId) {
  if (!analyticsEnabled || !userId) return
  if (posthog.get_distinct_id() === userId) return
  posthog.identify(userId)
}

/** Déconnexion : coupe le lien avec le compte précédent. */
export function resetUser() {
  if (!analyticsEnabled) return
  posthog.reset()
}
