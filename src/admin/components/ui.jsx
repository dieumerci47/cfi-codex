import { useEffect, useState } from 'react'
import { fmtInt } from '@/admin/lib/format'
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Skeleton } from '@/components/ui/skeleton'

/* ------------------------------------------------------------------ */
/* Mise en page                                                        */
/* ------------------------------------------------------------------ */
export function PageHeader({ title, description, actions }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="font-display text-[28px] leading-tight font-semibold tracking-tight">
          {title}
        </h1>
        {description && (
          <p className="mt-1 max-w-[62ch] text-sm text-muted-foreground">{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function Panel({ title, aside, children, className, bodyClassName }) {
  return (
    <section
      className={cn(
        'rounded-[18px] border border-border bg-card',
        className,
      )}
    >
      {(title || aside) && (
        <header className="flex items-center justify-between gap-3 px-5 pt-4 pb-2">
          {title && <h2 className="text-[15px] font-semibold">{title}</h2>}
          {aside}
        </header>
      )}
      <div className={cn('px-5 pb-5', !title && !aside && 'pt-5', bodyClassName)}>
        {children}
      </div>
    </section>
  )
}

export function EmptyState({ icon: Icon, title, children }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
      {Icon && (
        <span className="mb-1 inline-flex size-11 items-center justify-center rounded-2xl bg-secondary text-muted-foreground">
          <Icon className="size-5" />
        </span>
      )}
      <p className="font-semibold">{title}</p>
      {children && <p className="max-w-sm text-sm text-muted-foreground">{children}</p>}
    </div>
  )
}

export function ErrorState({ error, onRetry }) {
  return (
    <div className="rounded-[18px] border border-destructive/30 bg-destructive/5 px-5 py-6 text-sm">
      <p className="font-semibold text-destructive">Chargement impossible.</p>
      <p className="mt-1 text-muted-foreground">
        {error?.message?.includes('administrateurs')
          ? 'Ton compte n’a pas les droits administrateur.'
          : 'Vérifie ta connexion puis réessaie.'}
      </p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 rounded-lg border border-border px-3 py-1.5 text-sm font-medium hover:bg-card-2"
        >
          Réessayer
        </button>
      )}
    </div>
  )
}

export function RowsSkeleton({ rows = 6 }) {
  return (
    <div className="space-y-2">
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-14 w-full rounded-xl" />
      ))}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Filtres                                                             */
/* ------------------------------------------------------------------ */
export function SearchField({ value, onChange, placeholder = 'Rechercher…', className }) {
  const [local, setLocal] = useState(value ?? '')
  useEffect(() => {
    const t = setTimeout(() => {
      if (local !== (value ?? '')) onChange(local)
    }, 300)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [local])
  return (
    <label
      className={cn(
        'flex h-10 items-center gap-2 rounded-xl border border-border bg-card px-3 focus-within:ring-2 focus-within:ring-ring/50',
        className,
      )}
    >
      <Search className="size-4 shrink-0 text-muted-foreground-2" />
      <input
        value={local}
        onChange={(e) => setLocal(e.target.value)}
        placeholder={placeholder}
        className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground-2"
      />
      {local && (
        <button
          type="button"
          onClick={() => setLocal('')}
          aria-label="Effacer la recherche"
          className="text-muted-foreground-2 hover:text-foreground"
        >
          <X className="size-4" />
        </button>
      )}
    </label>
  )
}

/** Groupe de pastilles exclusives. options: [{value, label, count?}] */
export function Pills({ value, onChange, options, label }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const active = (value ?? '') === (o.value ?? '')
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={cn(
              'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium transition-colors',
              active
                ? 'border-primary-line bg-primary-soft text-primary'
                : 'border-border text-muted-foreground hover:bg-card-2 hover:text-foreground',
            )}
          >
            {o.label}
            {o.count != null && (
              <span className="tabular-nums text-[11px] opacity-70">{o.count}</span>
            )}
          </button>
        )
      })}
    </div>
  )
}

export function Select({ value, onChange, options, label, className }) {
  return (
    <select
      aria-label={label}
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value)}
      className={cn(
        'h-10 rounded-xl border border-border bg-card px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
        className,
      )}
    >
      {options.map((o) => (
        <option key={String(o.value)} value={o.value ?? ''}>
          {o.label}
        </option>
      ))}
    </select>
  )
}

export function Pagination({ offset, limit, total, onChange }) {
  if (!total || total <= limit) return null
  const page = Math.floor(offset / limit) + 1
  const pages = Math.ceil(total / limit)
  return (
    <div className="mt-4 flex items-center justify-between gap-3 text-sm">
      <span className="text-muted-foreground">
        {fmtInt(offset + 1)}–{fmtInt(Math.min(offset + limit, total))} sur {fmtInt(total)}
      </span>
      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onChange(Math.max(0, offset - limit))}
          className="inline-flex size-9 items-center justify-center rounded-lg border border-border disabled:opacity-40"
          aria-label="Page précédente"
        >
          <ChevronLeft className="size-4" />
        </button>
        <span className="px-2 tabular-nums">
          {page} / {pages}
        </span>
        <button
          type="button"
          disabled={page >= pages}
          onClick={() => onChange(offset + limit)}
          className="inline-flex size-9 items-center justify-center rounded-lg border border-border disabled:opacity-40"
          aria-label="Page suivante"
        >
          <ChevronRight className="size-4" />
        </button>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Étiquettes                                                          */
/* ------------------------------------------------------------------ */
const TONES = {
  neutral: 'bg-secondary text-muted-foreground',
  primary: 'bg-primary-soft text-primary',
  ember: 'bg-ember/12 text-ember',
  danger: 'bg-destructive/12 text-destructive',
}

export function Tag({ tone = 'neutral', children, className }) {
  return (
    <span
      className={cn(
        'inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-xs font-medium whitespace-nowrap',
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}

export function RoleTag({ role }) {
  if (role === 'superadmin') return <Tag tone="ember">Super-admin</Tag>
  if (role === 'admin') return <Tag tone="primary">Admin</Tag>
  return null
}

/** Petite ligne « libellé / valeur » pour les fiches détail. */
export function Meta({ label, children }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 truncate text-right font-medium">{children}</dd>
    </div>
  )
}
