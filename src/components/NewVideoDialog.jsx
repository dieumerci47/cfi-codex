import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'

import { friendlyError } from '@/lib/errors'
import { useYouTubeCheck } from '@/lib/youtube'
import { useCreateResource } from '@/lib/queries/collections'
import { YouTubeMark, YouTubePlayer } from '@/components/YouTubePlayer'
import { YouTubeLinkField } from '@/components/YouTubeLinkField'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'

/** Ajoute une vidéo YouTube (lien seulement, rien n'est uploadé) au dossier courant. */
export function NewVideoDialog({ collectionId, parentId }) {
  const [open, setOpen] = useState(false)
  const [link, setLink] = useState('')
  // null = pas encore modifié → on propose le titre YouTube
  const [customName, setCustomName] = useState(null)
  const check = useYouTubeCheck(link)
  const create = useCreateResource(collectionId)

  const name = customName ?? (check.title ?? '').slice(0, 255)

  const reset = () => {
    setLink('')
    setCustomName(null)
  }

  const submit = async (e) => {
    e.preventDefault()
    if (check.status !== 'ok' || !name.trim()) return
    try {
      await create.mutateAsync({
        kind: 'youtube',
        name: name.trim(),
        parent_id: parentId,
        youtube_id: check.videoId,
      })
      toast.success('Vidéo ajoutée ✦')
      reset()
      setOpen(false)
    } catch (err) {
      toast.error(friendlyError(err, 'Action impossible pour le moment.'))
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o)
        if (!o) reset()
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <YouTubeMark className="size-4" /> Vidéo
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Ajouter une vidéo YouTube</DialogTitle>
          <DialogDescription>
            Colle le lien : la vidéo reste sur YouTube et chaque lecture compte
            comme une vraie vue sur ta chaîne.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="yt-link">Lien YouTube</Label>
            <YouTubeLinkField
              id="yt-link"
              value={link}
              onChange={setLink}
              check={check}
              autoFocus
            />
          </div>

          {check.status === 'ok' && (
            <>
              <YouTubePlayer videoId={check.videoId} title={check.title} />
              <div className="space-y-1.5">
                <Label htmlFor="yt-name">Titre dans le cours</Label>
                <Input
                  id="yt-name"
                  value={name}
                  maxLength={255}
                  onChange={(e) => setCustomName(e.target.value)}
                />
                {check.author && (
                  <p className="font-meta text-xs text-muted-foreground">
                    Chaîne : {check.author}
                  </p>
                )}
              </div>
            </>
          )}

          <DialogFooter>
            <Button
              type="submit"
              disabled={create.isPending || check.status !== 'ok' || !name.trim()}
            >
              {create.isPending ? <Loader2 className="size-4 animate-spin" /> : 'Ajouter'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
