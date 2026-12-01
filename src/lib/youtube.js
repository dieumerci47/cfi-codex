// Vidéos YouTube : on ne garde que l'identifiant (11 caractères). La lecture
// passe par le lecteur officiel, donc les vues comptent sur YouTube.

import { useEffect, useState } from 'react'

// Même règle que public.extract_youtube_id (migration 20261201000001).
const YT_RE =
  /(?:youtube\.com\/(?:watch\?(?:[^\s#]*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/

/** Identifiant de la première vidéo YouTube trouvée dans un texte, sinon null. */
export function parseYouTubeId(text) {
  return text?.match(YT_RE)?.[1] ?? null
}

export const youtubeWatchUrl = (id) => `https://www.youtube.com/watch?v=${id}`
export const youtubeThumbUrl = (id) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`

/**
 * Titre et chaîne d'une vidéo via oEmbed (sans clé d'API).
 * Rejette avec un message clair si la vidéo est privée, supprimée ou si son
 * intégration est désactivée — elle ne pourrait pas être lue dans l'app.
 */
export async function fetchYouTubeInfo(id) {
  let res
  try {
    res = await fetch(
      `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(youtubeWatchUrl(id))}`,
    )
  } catch {
    throw new Error('Impossible de joindre YouTube. Vérifie ta connexion.')
  }
  if (res.status === 401)
    throw new Error('Le propriétaire de cette vidéo a désactivé sa lecture hors de YouTube.')
  if (!res.ok)
    throw new Error('Vidéo introuvable : elle doit être publique ou non répertoriée.')
  const data = await res.json()
  return { title: data.title ?? '', author: data.author_name ?? '' }
}

/**
 * Vérifie un lien collé (format + vidéo lisible hors de YouTube).
 * Retourne { videoId, status: 'idle'|'invalid'|'loading'|'ok'|'error', title, author, message }.
 */
export function useYouTubeCheck(link) {
  const [result, setResult] = useState(null)
  const videoId = parseYouTubeId(link)

  useEffect(() => {
    if (!videoId) return
    let alive = true
    fetchYouTubeInfo(videoId)
      .then((info) => alive && setResult({ id: videoId, status: 'ok', ...info }))
      .catch(
        (err) =>
          alive && setResult({ id: videoId, status: 'error', message: err.message }),
      )
    return () => {
      alive = false
    }
  }, [videoId])

  if (!videoId) return { videoId, status: link?.trim() ? 'invalid' : 'idle' }
  if (result?.id !== videoId) return { videoId, status: 'loading' }
  return { videoId, ...result }
}
