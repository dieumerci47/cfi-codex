import { UserCheck, UserPlus, Users } from 'lucide-react'
import { useAuth } from '@/features/auth/AuthProvider'
import {
  useMyFollowing,
  useMyFollowers,
  useToggleFollow,
} from '@/lib/queries/social'
import { Button } from '@/components/ui/button'

/**
 * Bouton suivre façon Instagram (masqué sur son propre profil) :
 *  - je ne le suis pas & il ne me suit pas  → « Suivre »
 *  - je ne le suis pas & il me suit          → « Suivre en retour »
 *  - je le suis & il ne me suit pas          → « Suivi »
 *  - abonnement mutuel                       → « Amis »
 */
export function FollowButton({ targetId, size = 'sm' }) {
  const { user } = useAuth()
  const { data: followingSet, isPending } = useMyFollowing()
  const { data: followersSet } = useMyFollowers()
  const toggle = useToggleFollow()

  if (!user || user.id === targetId) return null

  // Tant que « qui je suis » n'est pas chargé, état neutre désactivé (ne pas
  // afficher « Suivre » par défaut, ce serait trompeur).
  if (isPending) {
    return (
      <Button size={size} variant="outline" disabled className="opacity-60">
        …
      </Button>
    )
  }

  const following = followingSet?.has(targetId) ?? false
  const followedBy = followersSet?.has(targetId) ?? false

  let label
  let Icon
  if (following && followedBy) {
    label = 'Amis'
    Icon = Users
  } else if (following) {
    label = 'Suivi'
    Icon = UserCheck
  } else if (followedBy) {
    label = 'Suivre en retour'
    Icon = UserPlus
  } else {
    label = 'Suivre'
    Icon = UserPlus
  }

  return (
    <Button
      size={size}
      variant={following ? 'outline' : 'default'}
      disabled={toggle.isPending}
      onClick={() => toggle.mutate({ targetId, following })}
    >
      {/* État optimiste : reflète tout de suite le résultat du clic. */}
      <Icon className="size-4" /> {label}
    </Button>
  )
}
