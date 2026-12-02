import { MutationCache, QueryClient } from '@tanstack/react-query'
import { track } from '@/lib/analytics'

/**
 * Mesure d'audience des actions : une mutation déclare
 *   meta: { track: 'post_created' }
 * ou, pour ajouter des propriétés,
 *   meta: { track: (variables, data) => ['post_created', { has_video: true }] }
 * L'événement part une seule fois, ici, quand l'action a réussi.
 * Ne jamais y mettre de contenu (texte, noms, emails) : seulement des
 * catégories, booléens et compteurs.
 */
const mutationCache = new MutationCache({
  onSuccess: (data, variables, _context, mutation) => {
    const spec = mutation.options.meta?.track
    if (!spec) return
    if (typeof spec === 'string') return track(spec)
    const [event, props] = spec(variables, data) ?? []
    if (event) track(event, props)
  },
})

export const queryClient = new QueryClient({
  mutationCache,
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
})
