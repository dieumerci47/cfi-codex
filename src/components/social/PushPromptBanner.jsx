import { useState } from 'react'
import { BellRing, Loader2, X } from 'lucide-react'

import { usePushDevice } from '@/lib/push'

// Masquée pour la session en cours seulement : elle revient à la prochaine
// connexion tant que les notifications ne sont pas activées sur l'appareil.
const DISMISS_KEY = 'cirasphere:push-banner-dismissed'

/** Invite à activer les notifications push sur CET appareil. */
export function PushPromptBanner() {
  const { state, busy, enable } = usePushDevice()
  const [dismissed, setDismissed] = useState(
    () => sessionStorage.getItem(DISMISS_KEY) === '1',
  )

  // 'denied' : le navigateur bloque, le bouton ne servirait à rien.
  if (dismissed || state !== 'disabled') return null

  const dismiss = () => {
    sessionStorage.setItem(DISMISS_KEY, '1')
    setDismissed(true)
  }

  return (
    <div className="mx-auto max-w-[760px] px-4 pt-4 sm:px-6">
      <div className="relative flex items-center gap-3 rounded-[18px] border border-primary-line bg-primary-soft py-3 pr-11 pl-3.5">
        <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <BellRing className="size-4" />
        </span>
        <p className="min-w-0 flex-1 text-sm leading-snug">
          <span className="font-medium">Active les notifications</span>{' '}
          <span className="text-foreground-soft">
            pour être prévenu sur cet appareil.
          </span>
        </p>
        <button
          onClick={enable}
          disabled={busy}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-primary px-3.5 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          {busy && <Loader2 className="size-3.5 animate-spin" />}
          Activer
        </button>
        <button
          onClick={dismiss}
          aria-label="Masquer"
          className="absolute top-1/2 right-2 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          <X className="size-4" />
        </button>
      </div>
    </div>
  )
}
