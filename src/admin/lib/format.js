import { format, formatDistanceToNowStrict } from 'date-fns'
import { fr } from 'date-fns/locale'

/* ------------------------------------------------------------------ */
/* Formatage                                                           */
/* ------------------------------------------------------------------ */
export const fmtInt = (n) => new Intl.NumberFormat('fr-FR').format(Number(n ?? 0))

export function fmtBytes(b) {
  const n = Number(b ?? 0)
  if (n < 1024) return `${n} o`
  const u = ['Ko', 'Mo', 'Go', 'To']
  let v = n / 1024
  let i = 0
  while (v >= 1024 && i < u.length - 1) {
    v /= 1024
    i++
  }
  return `${v.toFixed(v < 10 ? 1 : 0).replace('.', ',')} ${u[i]}`
}

export const fmtDate = (d) => (d ? format(new Date(d), 'd MMM yyyy', { locale: fr }) : '—')
export const fmtDateTime = (d) =>
  d ? format(new Date(d), 'd MMM yyyy, HH:mm', { locale: fr }) : '—'
export const fmtAgo = (d) =>
  d ? `il y a ${formatDistanceToNowStrict(new Date(d), { locale: fr })}` : 'jamais'

/** Variation en % vs période précédente (null si non calculable). */
export function delta(cur, prev) {
  const c = Number(cur ?? 0)
  const p = Number(prev ?? 0)
  if (p === 0) return c === 0 ? 0 : null
  return ((c - p) / p) * 100
}

export const REPORT_STATUS = {
  open: { label: 'Ouvert', tone: 'ember' },
  in_review: { label: 'En cours', tone: 'primary' },
  resolved: { label: 'Résolu', tone: 'neutral' },
  rejected: { label: 'Rejeté', tone: 'neutral' },
}

export const TARGET_LABEL = {
  post: 'Publication',
  comment: 'Commentaire',
  collection: 'Cours',
  resource: 'Fichier',
  profile: 'Profil',
  status: 'Statut',
  message: 'Message privé',
}

