/**
 * Palette « Ta couleur » : chaque élève choisit son accent, qui remplace
 * --primary dans toute l'app. Chaque couleur a une variante sombre et claire ;
 * l'id (= hex sombre) sert de clé stable (aussi stockée dans profiles.accent_color).
 */
export const ACCENTS = [
  { id: '#2dbe8a', name: 'Émeraude', dark: '#2dbe8a', light: '#0f7a4f' },
  { id: '#e8a33d', name: 'Braise', dark: '#e8a33d', light: '#bf6a12' },
  { id: '#5aa0e8', name: 'Bleu nuit', dark: '#5aa0e8', light: '#2563a8' },
  { id: '#b889e0', name: 'Améthyste', dark: '#b889e0', light: '#8a4fb0' },
  { id: '#e87a73', name: 'Corail', dark: '#e87a73', light: '#b5403a' },
]

export const DEFAULT_ACCENT = ACCENTS[0].id
export const ACCENT_FG_DARK = '#0d0c08'
export const ACCENT_FG_LIGHT = '#fff7ec'
