import { useState } from 'react'
import { Play } from 'lucide-react'

import { cn } from '@/lib/utils'
import { youtubeThumbUrl } from '@/lib/youtube'

/** Pastille « play » rouge qui signale une vidéo YouTube (icônes, boutons). */
export function YouTubeMark({ className }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <rect x="1.5" y="5" width="21" height="14" rx="4" fill="#ff0033" />
      <path d="M10 9.2v5.6l4.8-2.8z" fill="#fff" />
    </svg>
  )
}

/**
 * Lecteur YouTube officiel, chargé seulement au clic : la miniature s'affiche
 * d'abord (page légère, aucun appel à YouTube avant), puis l'iframe démarre la
 * lecture. Lecture lancée par l'utilisateur dans le lecteur officiel → la vue
 * est comptée par YouTube sur la vraie vidéo.
 */
export function YouTubePlayer({ videoId, title, className }) {
  const [playing, setPlaying] = useState(false)

  return (
    <div
      className={cn(
        'relative aspect-video w-full overflow-hidden rounded-xl bg-black',
        className,
      )}
    >
      {playing ? (
        <iframe
          src={`https://www.youtube.com/embed/${videoId}?autoplay=1&rel=0&playsinline=1`}
          title={title || 'Vidéo YouTube'}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
          className="absolute inset-0 size-full border-0"
        />
      ) : (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            setPlaying(true)
          }}
          aria-label={title ? `Lire « ${title} »` : 'Lire la vidéo'}
          className="group absolute inset-0 size-full"
        >
          <img
            src={youtubeThumbUrl(videoId)}
            alt=""
            loading="lazy"
            className="size-full object-cover opacity-90 transition-opacity group-hover:opacity-100"
          />
          <span className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
          {title && (
            <span className="absolute inset-x-0 bottom-0 line-clamp-2 px-3.5 pb-3 text-left text-sm font-medium text-white">
              {title}
            </span>
          )}
          <span className="absolute top-1/2 left-1/2 inline-flex size-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-[#ff0033] text-white shadow-lg transition-transform group-hover:scale-110">
            <Play className="ml-0.5 size-6 fill-current" />
          </span>
        </button>
      )}
    </div>
  )
}
