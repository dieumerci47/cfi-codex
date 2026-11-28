import { createContext, useContext, useEffect, useState } from 'react'
import { useTheme } from '@/components/theme-provider'
import {
  ACCENTS,
  DEFAULT_ACCENT,
  ACCENT_FG_DARK,
  ACCENT_FG_LIGHT,
} from '@/lib/accents'

const STORAGE_KEY = 'cirasphere-accent'

const AccentContext = createContext({
  accent: DEFAULT_ACCENT,
  setAccent: () => {},
  accents: ACCENTS,
})

function resolveTheme(theme) {
  if (theme === 'system') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light'
  }
  return theme === 'light' ? 'light' : 'dark'
}

function applyAccent(accentId, theme) {
  const a = ACCENTS.find((x) => x.id === accentId) ?? ACCENTS[0]
  const resolved = resolveTheme(theme)
  const value = resolved === 'light' ? a.light : a.dark
  const root = document.documentElement
  root.style.setProperty('--primary', value)
  root.style.setProperty(
    '--primary-foreground',
    resolved === 'light' ? ACCENT_FG_LIGHT : ACCENT_FG_DARK,
  )
}

/**
 * Pose la couleur perso sur <html> et la garde synchro avec le thème
 * (chaque accent a une teinte sombre/claire différente).
 */
export function AccentProvider({ children }) {
  const { theme } = useTheme()
  const [accent, setAccentState] = useState(
    () => localStorage.getItem(STORAGE_KEY) || DEFAULT_ACCENT,
  )

  // Réapplique à chaque changement d'accent OU de thème.
  useEffect(() => {
    applyAccent(accent, theme)
    // En mode « system », suivre les bascules OS.
    if (theme === 'system') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)')
      const onChange = () => applyAccent(accent, 'system')
      mq.addEventListener('change', onChange)
      return () => mq.removeEventListener('change', onChange)
    }
  }, [accent, theme])

  const setAccent = (next) => {
    localStorage.setItem(STORAGE_KEY, next)
    setAccentState(next)
  }

  return (
    <AccentContext.Provider value={{ accent, setAccent, accents: ACCENTS }}>
      {children}
    </AccentContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAccent() {
  return useContext(AccentContext)
}
