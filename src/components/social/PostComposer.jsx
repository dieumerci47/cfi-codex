import { useEffect, useRef, useState } from 'react'
import { FolderTree, ImagePlus, Loader2, X } from 'lucide-react'
import { toast } from 'sonner'

import { cn } from '@/lib/utils'
import { friendlyError } from '@/lib/errors'
import { useAuth } from '@/features/auth/AuthProvider'
import { useCreatePost } from '@/lib/queries/social'
import { useCollections } from '@/lib/queries/collections'
import { useMyProfile } from '@/lib/queries/profile'
import { parseYouTubeId, useYouTubeCheck, youtubeWatchUrl } from '@/lib/youtube'
import { YouTubeMark, YouTubePlayer } from '@/components/YouTubePlayer'
import { YouTubeLinkField } from '@/components/YouTubeLinkField'

export function PostComposer({ autoFocus = false, shareCollectionId = '' }) {
  const { user } = useAuth()
  const { data: profile } = useMyProfile()
  const { data: collections } = useCollections(user?.id)
  const create = useCreatePost()
  const fileInput = useRef(null)
  const textareaRef = useRef(null)

  const [body, setBody] = useState('')
  const [files, setFiles] = useState([])
  const [collectionId, setCollectionId] = useState(shareCollectionId || '')
  const [focused, setFocused] = useState(autoFocus)
  // Vidéo ajoutée via le bouton « Vidéo » (sans rapport obligatoire avec un cours)
  const [videoOpen, setVideoOpen] = useState(false)
  const [videoLink, setVideoLink] = useState('')
  const videoCheck = useYouTubeCheck(videoLink)
  const attachedId = videoCheck.status === 'ok' ? videoCheck.videoId : null

  // Un lien collé dans le texte prime : c'est lui que la base retiendra.
  const bodyVideoId = parseYouTubeId(body)
  const youtubeId = bodyVideoId ?? attachedId
  const canPost = body.trim() || files.length > 0 || collectionId || attachedId
  const chosen = collections?.find((c) => c.id === collectionId)

  // Focus auto quand on arrive via « Partager » / « + » (?compose=1).
  useEffect(() => {
    if (autoFocus) textareaRef.current?.focus()
  }, [autoFocus])

  const addFiles = (e) => {
    const picked = Array.from(e.target.files ?? []).slice(0, 4)
    setFiles((prev) => [...prev, ...picked].slice(0, 4))
    e.target.value = ''
  }

  const removeFile = (idx) =>
    setFiles((prev) => prev.filter((_, i) => i !== idx))

  const closeVideo = () => {
    setVideoOpen(false)
    setVideoLink('')
  }

  const submit = async (e) => {
    e.preventDefault()
    if (!canPost) return
    // La vidéo est enregistrée comme lien dans le texte : la base en déduit
    // posts.youtube_id (trigger), le client n'écrit jamais l'id lui-même.
    const text =
      attachedId && !bodyVideoId
        ? `${body.trim()}
${youtubeWatchUrl(attachedId)}`.trim()
        : body
    try {
      await create.mutateAsync({ body: text, files, collection_id: collectionId })
      setBody('')
      closeVideo()
      setFiles([])
      setCollectionId('')
      setFocused(false)
      toast.success('Publié ✦')
    } catch (err) {
      toast.error(friendlyError(err, 'Échec de la publication.'))
    }
  }

  return (
    <form
      onSubmit={submit}
      className="overflow-hidden rounded-[18px] border border-border bg-card transition-colors focus-within:border-primary-line"
    >
      <div className="flex gap-3 p-4">
        <span className="inline-flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary font-meta text-sm font-semibold text-primary-foreground">
          {profile?.avatar_url ? (
            <img
              src={profile.avatar_url}
              alt=""
              className="size-full object-cover"
            />
          ) : (
            (profile?.full_name || profile?.username || '?')
              .split(/\s+/)
              .slice(0, 2)
              .map((w) => w[0]?.toUpperCase())
              .join('')
          )}
        </span>
        <textarea
          ref={textareaRef}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onFocus={() => setFocused(true)}
          rows={focused || body ? 3 : 1}
          placeholder="Qu’as-tu appris aujourd’hui ?"
          className="min-h-0 flex-1 resize-none bg-transparent pt-2 text-[15px] leading-relaxed outline-none placeholder:text-muted-foreground-2"
        />
      </div>

      {/* Ajout d'une vidéo YouTube par lien */}
      {videoOpen && !youtubeId && (
        <div className="flex items-start gap-2 px-4 pb-2">
          <div className="flex-1">
            <YouTubeLinkField
              value={videoLink}
              onChange={setVideoLink}
              check={videoCheck}
              autoFocus
            />
          </div>
          <button
            type="button"
            onClick={closeVideo}
            aria-label="Annuler la vidéo"
            className="mt-1.5 rounded-full p-1 text-muted-foreground hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        </div>
      )}

      {/* Aperçu de la vidéo (lien du texte ou ajoutée via le bouton) */}
      {youtubeId && (
        <div className="relative px-4 pb-2">
          <YouTubePlayer
            videoId={youtubeId}
            title={youtubeId === attachedId ? videoCheck.title : undefined}
          />
          {!bodyVideoId && (
            <button
              type="button"
              onClick={closeVideo}
              aria-label="Retirer la vidéo"
              className="absolute right-6 top-2 rounded-full bg-background/80 p-1 text-foreground backdrop-blur transition-transform active:scale-90"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Aperçu des images */}
      {files.length > 0 && (
        <div className="grid grid-cols-4 gap-2 px-4 pb-2">
          {files.map((f, i) => (
            <div
              key={i}
              className="group relative aspect-square overflow-hidden rounded-xl border border-border"
            >
              <img
                src={URL.createObjectURL(f)}
                alt=""
                className="size-full object-cover"
              />
              <button
                type="button"
                onClick={() => removeFile(i)}
                className="absolute right-1.5 top-1.5 rounded-full bg-background/80 p-1 text-foreground backdrop-blur transition-transform active:scale-90"
                aria-label="Retirer"
              >
                <X className="size-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Cours sélectionné */}
      {chosen && (
        <div className="px-4 pb-1">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-3 py-1 font-meta text-xs text-primary">
            <FolderTree className="size-3.5" />
            {chosen.title}
            <button
              type="button"
              onClick={() => setCollectionId('')}
              aria-label="Retirer le cours"
              className="ml-0.5 rounded-full hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          </span>
        </div>
      )}

      {/* Barre d'actions */}
      <div className="flex items-center gap-2 border-t border-border px-3 py-2.5">
        <button
          type="button"
          onClick={() => fileInput.current?.click()}
          aria-label="Ajouter une photo"
          className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-card-2 hover:text-foreground"
        >
          <ImagePlus className="size-4" />
          <span className="hidden sm:inline">Photo</span>
        </button>
        {!youtubeId && !videoOpen && (
          <button
            type="button"
            onClick={() => setVideoOpen(true)}
            aria-label="Ajouter une vidéo YouTube"
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-card-2 hover:text-foreground"
          >
            <YouTubeMark className="size-4" />
            <span className="hidden sm:inline">Vidéo</span>
          </button>
        )}
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={addFiles}
        />

        {/* Partage d'un cours (select stylé en pill) */}
        {!chosen && (
          <div className="relative inline-flex items-center">
            <FolderTree className="pointer-events-none absolute left-3 size-4 text-muted-foreground" />
            <select
              value={collectionId}
              onChange={(e) => setCollectionId(e.target.value)}
              className="h-8 max-w-40 truncate rounded-full border border-border bg-transparent pl-8 pr-3 text-sm font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">Cours</option>
              {collections?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </div>
        )}

        <button
          type="submit"
          disabled={!canPost || create.isPending}
          className={cn(
            'ml-auto inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-1.5 text-sm font-semibold text-primary-foreground transition-opacity',
            canPost ? 'glow-primary hover:opacity-90' : 'opacity-40',
          )}
        >
          {create.isPending ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            'Publier'
          )}
        </button>
      </div>
    </form>
  )
}
