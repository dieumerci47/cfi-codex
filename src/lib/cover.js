// Couleur de « matière » d'un cours (dos/couverture de livre, halo du détail).
// Déterministe à partir de l'id de la collection, partagée par la bibliothèque
// et la page de détail pour rester strictement cohérente.
export const COVER_COLORS = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)',
]

export function coverColor(id) {
  if (!id) return COVER_COLORS[0]
  const hash = [...id].reduce((a, c) => a + c.charCodeAt(0), 0)
  return COVER_COLORS[hash % COVER_COLORS.length]
}
