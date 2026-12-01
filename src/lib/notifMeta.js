// Présentation des types de notification, partagée par la cloche, la page
// Notifications et les toasts en direct. `text` suit le nom de l'acteur dans
// les listes ; `toast` (optionnel) le remplace dans un toast sans contexte.
import {
  BadgeCheck,
  Bell,
  FilePlus2,
  FolderTree,
  Heart,
  Megaphone,
  MessageCircle,
  UserPlus,
} from 'lucide-react'

export const NOTIF_META = {
  follow: { icon: UserPlus, color: 'text-primary', text: 'a commencé à te suivre' },
  like: { icon: Heart, color: 'text-ember', text: 'a aimé ta publication' },
  comment: { icon: MessageCircle, color: 'text-primary', text: 'a commenté ta publication' },
  collection_invite: {
    icon: FolderTree,
    color: 'text-primary',
    text: 't’a ajouté comme éditeur de',
    toast: 't’a ajouté à une collection',
  },
  collection_change: {
    icon: FilePlus2,
    color: 'text-ember',
    text: 'a modifié',
    toast: 'a modifié une collection',
  },
  announcement: { icon: Megaphone, color: 'text-primary', text: 'Annonce de l’école' },
  verified: {
    icon: BadgeCheck,
    color: 'text-primary',
    text: '— ton compte est maintenant certifié 🎉',
    toast: 'Ton compte est maintenant certifié ✔',
  },
}

const FALLBACK = { icon: Bell, color: 'text-primary', text: 'nouvelle notification' }

export function notifMeta(type) {
  return NOTIF_META[type] ?? FALLBACK
}
