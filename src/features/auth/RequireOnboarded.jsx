import { useEffect } from 'react'
import { Navigate } from 'react-router-dom'
import { toast } from 'sonner'
import { useMyProfile } from '@/lib/queries/profile'
import { useAuth } from '@/features/auth/AuthProvider'
import { FullScreenLoader } from '@/components/FullScreenLoader'

/**
 * À utiliser dans les routes privées : si le profil n'a pas de username,
 * l'utilisateur n'a pas terminé l'onboarding → on l'y envoie.
 * Un compte banni est déconnecté avec le motif (le blocage réel est en base :
 * Supabase Auth refuse la connexion et la RLS interdit toute création).
 */
export function RequireOnboarded({ children }) {
  const { data: profile, isLoading } = useMyProfile()
  const { signOut } = useAuth()
  const banned = !!profile?.is_banned

  useEffect(() => {
    if (!banned) return
    toast.error(
      `Ton compte est suspendu${profile.banned_reason ? ` : ${profile.banned_reason}` : '.'}`,
      { duration: 12_000, id: 'banned' },
    )
    signOut()
  }, [banned, profile?.banned_reason, signOut])

  if (isLoading || banned) return <FullScreenLoader />
  if (!profile?.username) return <Navigate to="/onboarding" replace />

  return children
}
