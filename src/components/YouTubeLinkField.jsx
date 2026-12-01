import { Loader2 } from 'lucide-react'

import { Input } from '@/components/ui/input'

/**
 * Champ « lien YouTube » + retour de vérification. `check` vient de
 * useYouTubeCheck(value) (src/lib/youtube.js).
 */
export function YouTubeLinkField({ id, value, onChange, check, autoFocus = false }) {
  return (
    <div className="space-y-1.5">
      <Input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="https://youtu.be/…"
        inputMode="url"
        autoFocus={autoFocus}
      />
      {check.status === 'invalid' && (
        <p className="text-xs text-destructive">Ce n’est pas un lien de vidéo YouTube.</p>
      )}
      {check.status === 'loading' && (
        <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <Loader2 className="size-3 animate-spin" /> Vérification de la vidéo…
        </p>
      )}
      {check.status === 'error' && (
        <p className="text-xs text-destructive">{check.message}</p>
      )}
    </div>
  )
}
