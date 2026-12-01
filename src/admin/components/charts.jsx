import { useEffect, useMemo, useState } from 'react'
import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
} from 'chart.js'
import { Bar, Doughnut, Line } from 'react-chartjs-2'
import { useTheme } from '@/components/theme-provider'
import { prefersReducedMotion } from '@/components/motion'

ChartJS.register(
  ArcElement,
  BarElement,
  CategoryScale,
  Filler,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
)

const VARS = [
  'primary',
  'ember',
  'foreground',
  'muted-foreground',
  'muted-foreground-2',
  'border',
  'card',
  'popover',
  'popover-foreground',
  'chart-1',
  'chart-2',
  'chart-3',
  'chart-4',
  'chart-5',
  'destructive',
]

/**
 * Lit les tokens CSS (thème + couleur perso) pour Chart.js, qui ne sait pas
 * résoudre `var(--x)`. Relu à chaque changement de thème ou d'accent.
 */
function useChartColors() {
  const { theme } = useTheme()
  const [tick, setTick] = useState(0)

  useEffect(() => {
    // L'AccentProvider réécrit --primary sur <html> : on observe le style.
    const obs = new MutationObserver(() => setTick((t) => t + 1))
    obs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['style', 'class'],
    })
    return () => obs.disconnect()
  }, [])

  return useMemo(() => {
    const cs = getComputedStyle(document.documentElement)
    const out = {}
    for (const v of VARS) out[v] = cs.getPropertyValue(`--${v}`).trim() || '#888'
    out.series = [out['chart-1'], out['chart-2'], out['chart-3'], out['chart-4'], out['chart-5']]
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme, tick])
}

// color-mix n'est pas compris par le canvas : on convertit hex → rgba.
function hexA(hex, a) {
  const h = hex.replace('#', '')
  if (h.length !== 6) return hex
  const n = parseInt(h, 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`
}

function baseOptions(c) {
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: prefersReducedMotion() ? false : { duration: 500 },
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: c.popover,
        titleColor: c['popover-foreground'],
        bodyColor: c['popover-foreground'],
        borderColor: c.border,
        borderWidth: 1,
        padding: 10,
        cornerRadius: 10,
        titleFont: { family: 'Plus Jakarta Sans', weight: '600' },
        bodyFont: { family: 'Plus Jakarta Sans' },
        boxPadding: 4,
      },
    },
  }
}

function axes(c, { stacked = false } = {}) {
  const tick = { color: c['muted-foreground-2'], font: { family: 'JetBrains Mono', size: 10 } }
  return {
    x: {
      stacked,
      grid: { display: false },
      border: { display: false },
      ticks: { ...tick, maxRotation: 0, autoSkipPadding: 14 },
    },
    y: {
      stacked,
      beginAtZero: true,
      grid: { color: hexA(c.border.startsWith('#') ? c.border : '#888888', 0.9), drawTicks: false },
      border: { display: false },
      ticks: { ...tick, padding: 8, precision: 0 },
    },
  }
}

/** Mini-courbe de fond pour les cartes KPI. */
export function Sparkline({ data, color, className }) {
  const c = useChartColors()
  const col = color ?? c.primary
  return (
    <div className={className} aria-hidden="true">
      <Line
        data={{
          labels: data.map((_, i) => i),
          datasets: [
            {
              data,
              borderColor: col,
              borderWidth: 1.75,
              tension: 0.35,
              pointRadius: 0,
              fill: true,
              backgroundColor: (ctx) => {
                const { chart } = ctx
                const area = chart.chartArea
                if (!area) return 'transparent'
                const g = chart.ctx.createLinearGradient(0, area.top, 0, area.bottom)
                g.addColorStop(0, hexA(col, 0.28))
                g.addColorStop(1, hexA(col, 0))
                return g
              },
            },
          ],
        }}
        options={{
          responsive: true,
          maintainAspectRatio: false,
          animation: false,
          plugins: { legend: { display: false }, tooltip: { enabled: false } },
          scales: { x: { display: false }, y: { display: false, beginAtZero: true } },
          elements: { line: { capBezierPoints: true } },
        }}
      />
    </div>
  )
}

/** Barres empilées (activité par jour). datasets: [{label, data, colorKey}] */
export function StackedBars({ labels, datasets }) {
  const c = useChartColors()
  return (
    <Bar
      data={{
        labels,
        datasets: datasets.map((d) => ({
          label: d.label,
          data: d.data,
          backgroundColor: c[d.colorKey] ?? d.colorKey,
          borderRadius: 4,
          borderSkipped: false,
          maxBarThickness: 18,
          categoryPercentage: 0.7,
        })),
      }}
      options={{ ...baseOptions(c), scales: axes(c, { stacked: true }) }}
    />
  )
}

/** Courbes (inscriptions / actifs). */
export function Lines({ labels, datasets }) {
  const c = useChartColors()
  return (
    <Line
      data={{
        labels,
        datasets: datasets.map((d, i) => {
          const col = c[d.colorKey] ?? d.colorKey
          return {
            label: d.label,
            data: d.data,
            borderColor: col,
            backgroundColor: i === 0 ? hexA(col, 0.12) : 'transparent',
            fill: i === 0,
            borderWidth: 2,
            tension: 0.35,
            pointRadius: 0,
            pointHoverRadius: 4,
            pointHoverBackgroundColor: col,
            borderDash: d.dashed ? [4, 4] : undefined,
          }
        }),
      }}
      options={{ ...baseOptions(c), scales: axes(c) }}
    />
  )
}

/** Donut + légende HTML (plus lisible que la légende canvas). */
export function Donut({ items, center, centerLabel }) {
  const c = useChartColors()
  const colors = items.map((it, i) =>
    it.color ? resolveColor(it.color) : c.series[i % c.series.length],
  )
  const total = items.reduce((s, it) => s + it.value, 0)
  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
      <div className="relative size-40 shrink-0">
        <Doughnut
          data={{
            labels: items.map((it) => it.label),
            datasets: [
              {
                data: items.map((it) => it.value),
                backgroundColor: colors,
                borderColor: c.card,
                borderWidth: 3,
                hoverOffset: 4,
              },
            ],
          }}
          options={{
            ...baseOptions(c),
            cutout: '72%',
            interaction: { mode: 'nearest', intersect: true },
          }}
        />
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-bold tabular-nums">{center ?? total}</span>
          {centerLabel && (
            <span className="text-[11px] text-muted-foreground">{centerLabel}</span>
          )}
        </div>
      </div>
      <ul className="w-full min-w-0 flex-1 space-y-1.5">
        {items.slice(0, 7).map((it, i) => (
          <li key={it.label} className="flex items-center gap-2 text-sm">
            <span
              className="size-2.5 shrink-0 rounded-full"
              style={{ background: colors[i] }}
            />
            <span className="min-w-0 flex-1 truncate">{it.label}</span>
            <span className="font-semibold tabular-nums">{it.value}</span>
            <span className="w-10 text-right text-xs tabular-nums text-muted-foreground-2">
              {total ? Math.round((it.value / total) * 100) : 0}%
            </span>
          </li>
        ))}
        {items.length > 7 && (
          <li className="text-xs text-muted-foreground-2">
            + {items.length - 7} autres
          </li>
        )}
      </ul>
    </div>
  )
}

function resolveColor(col) {
  if (!col.startsWith('var(')) return col
  const name = col.slice(4, -1).trim()
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
}
