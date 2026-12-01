import { useState } from 'react'
import { CalendarRange } from 'lucide-react'
import { format } from 'date-fns'
import { fr } from 'date-fns/locale'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import { PRESETS, usePeriod } from '@/admin/period'

/** Sélecteur de période : 7 / 30 / 90 jours ou dates libres. */
export function DateRangePicker() {
  const period = usePeriod()
  const [open, setOpen] = useState(false)
  const [from, setFrom] = useState(period.from)
  const [to, setTo] = useState(period.to)

  const label = period.preset
    ? `${PRESETS.find((p) => p.id === period.preset)?.days} derniers jours`
    : `${format(new Date(period.from), 'd MMM', { locale: fr })} – ${format(new Date(period.to), 'd MMM yyyy', { locale: fr })}`

  const valid = from && to && from <= to

  return (
    <div className="flex items-center gap-1 rounded-xl border border-border bg-card p-1">
      {PRESETS.map((p) => (
        <button
          key={p.id}
          type="button"
          onClick={() => period.setPreset(p.id)}
          aria-pressed={period.preset === p.id}
          className={cn(
            'hidden h-8 rounded-lg px-2.5 text-[13px] font-medium transition-colors sm:inline-flex sm:items-center',
            period.preset === p.id
              ? 'bg-primary-soft text-primary'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {p.label}
        </button>
      ))}
      <Popover
        open={open}
        onOpenChange={(o) => {
          setOpen(o)
          if (o) {
            setFrom(period.from)
            setTo(period.to)
          }
        }}
      >
        <PopoverTrigger
          className={cn(
            'inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
            !period.preset ? 'bg-primary-soft text-primary' : 'text-muted-foreground hover:text-foreground',
          )}
        >
          <CalendarRange className="size-4" />
          <span className="sm:hidden">{label}</span>
          <span className="hidden sm:inline">{period.preset ? 'Dates' : label}</span>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-72 rounded-2xl p-4">
          <p className="mb-3 text-sm font-semibold">Période personnalisée</p>
          <div className="mb-3 flex gap-1.5 sm:hidden">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  period.setPreset(p.id)
                  setOpen(false)
                }}
                className="h-8 flex-1 rounded-lg border border-border text-[13px]"
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs text-muted-foreground">
              Du
              <input
                type="date"
                value={from}
                max={to}
                onChange={(e) => setFrom(e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-border bg-background px-2 text-sm text-foreground"
              />
            </label>
            <label className="text-xs text-muted-foreground">
              Au
              <input
                type="date"
                value={to}
                min={from}
                onChange={(e) => setTo(e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-border bg-background px-2 text-sm text-foreground"
              />
            </label>
          </div>
          <button
            type="button"
            disabled={!valid}
            onClick={() => {
              period.setRange(from, to)
              setOpen(false)
            }}
            className="mt-3 h-9 w-full rounded-lg bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-50"
          >
            Appliquer
          </button>
        </PopoverContent>
      </Popover>
    </div>
  )
}
