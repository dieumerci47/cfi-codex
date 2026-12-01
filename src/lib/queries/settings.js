import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'

/** Paramètres applicatifs pilotés depuis l'admin (table `app_settings`). */
export function useAppSettings() {
  return useQuery({
    queryKey: ['app-settings'],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('app_settings').select('*')
      if (error) throw error
      return Object.fromEntries(data.map((r) => [r.key, r]))
    },
  })
}

/** Drapeaux de fonctionnalités (activés par défaut tant que rien n'est chargé). */
export function useFeatureFlags() {
  const { data } = useAppSettings()
  const on = (k) => data?.[k]?.value !== false
  return {
    posts: on('feature_posts'),
    statuses: on('feature_statuses'),
    messaging: on('feature_messaging'),
  }
}

/** Domaine email imposé à l'inscription ('' = aucun). Repli sur la variable d'env. */
export function useSignupDomain() {
  const { data } = useAppSettings()
  const v = data?.signup_email_domain?.value
  const fromDb = typeof v === 'string' ? v.trim() : ''
  return fromDb || import.meta.env.VITE_SCHOOL_EMAIL_DOMAIN?.trim() || ''
}
