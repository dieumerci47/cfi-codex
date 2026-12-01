/* eslint-disable react-refresh/only-export-components -- hook et composants liés, volontairement ensemble */
import { createContext, useContext, useMemo, useState } from 'react'
import { subDays } from 'date-fns'
import { toISODate } from '@/lib/queries/admin'

/** Période d'analyse partagée par la barre du haut et le tableau de bord. */
const PeriodContext = createContext(null)

export const PRESETS = [
  { id: '7', label: '7 j', days: 7 },
  { id: '30', label: '30 j', days: 30 },
  { id: '90', label: '90 j', days: 90 },
]

const KEY = 'cirasphere-admin-period'

function read() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY))
    if (v?.preset || (v?.from && v?.to)) return v
  } catch {
    /* ignore */
  }
  return { preset: '30' }
}

export function PeriodProvider({ children }) {
  const [state, setState] = useState(read)

  const value = useMemo(() => {
    let from
    let to
    if (state.preset) {
      const days = PRESETS.find((p) => p.id === state.preset)?.days ?? 30
      to = new Date()
      from = subDays(to, days - 1)
    } else {
      from = new Date(state.from)
      to = new Date(state.to)
    }
    const set = (next) => {
      localStorage.setItem(KEY, JSON.stringify(next))
      setState(next)
    }
    return {
      preset: state.preset ?? null,
      from: toISODate(from),
      to: toISODate(to),
      setPreset: (preset) => set({ preset }),
      setRange: (f, t) => set({ from: f, to: t }),
    }
  }, [state])

  return <PeriodContext.Provider value={value}>{children}</PeriodContext.Provider>
}

export function usePeriod() {
  return useContext(PeriodContext)
}
