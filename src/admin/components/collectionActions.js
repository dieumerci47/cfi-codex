import { toast } from 'sonner'
import { friendlyError } from '@/lib/errors'
import {
  useAdminDeleteCollection,
  useFeatureCollection,
  useSetCollectionVisibility,
} from '@/lib/queries/admin'
import { useConfirm } from '@/components/ConfirmProvider'

/** Actions de modération d'un cours (partagées liste / détail). */
export function useCollectionActions({ afterDelete } = {}) {
  const confirm = useConfirm()
  const vis = useSetCollectionVisibility()
  const feat = useFeatureCollection()
  const del = useAdminDeleteCollection()

  const run = async (p, ok, fail) => {
    try {
      await p
      toast.success(ok)
    } catch (err) {
      toast.error(friendlyError(err, fail))
    }
  }

  return {
    toggleVisibility: (c) => {
      const to = c.visibility === 'public' ? 'private' : 'public'
      return run(
        vis.mutateAsync({ id: c.id, visibility: to }),
        to === 'public' ? 'Cours rendu public.' : 'Cours rendu privé.',
        'Changement de visibilité impossible.',
      )
    },
    toggleFeatured: (c) =>
      run(
        feat.mutateAsync({ id: c.id, value: !c.is_featured }),
        c.is_featured ? 'Cours retiré de la mise en avant.' : 'Cours mis en avant.',
        'Mise en avant impossible.',
      ),
    remove: async (c) => {
      const ok = await confirm({
        title: `Supprimer le cours « ${c.title} » ?`,
        description:
          'Tous ses dossiers, notes et fichiers seront effacés pour tout le monde. Cette action est irréversible.',
        confirmLabel: 'Supprimer le cours',
      })
      if (!ok) return
      try {
        await del.mutateAsync({ id: c.id })
        toast.success('Cours supprimé.')
        afterDelete?.()
      } catch (err) {
        toast.error(friendlyError(err, 'Suppression impossible.'))
      }
    },
  }
}

