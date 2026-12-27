import { useMemo, useRef, useState } from 'react'
import { cn } from 'cn'
import { adminLanguage, tr } from '@/lib/tr'

/** Which line is which on a TrendChart */
export function TrendLegend() {
  return (
    <div className="flex gap-4 text-xs text-muted-foreground">
      <span className="inline-flex items-center gap-1.5">
        <span className="h-0.5 w-4 rounded-full bg-brand" />
        {tr('This period')}
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="w-4 border-t-2 border-dashed border-muted-foreground/60" />
        {tr('Previous period')}
      </span>
    </div>
  )
}

const dayLabel = (date: string, opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }) =>
  new Intl.DateTimeFormat(adminLanguage(), { ...opts, timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))

// Round axis maximum: 1, 2, 2.5 or 5 times a power of ten
function niceMax(v: number) {
  if (v <= 0) return 1
  const pow = 10 ** Math.floor(Math.log10(v))
  return ([1, 2, 2.5, 5, 10].find((m) => m * pow >= v) ?? 10) * pow
}

const W = 600
const H = 220

export type TrendPoint = {
  /** YYYY-MM-DD */
  date: string
  previousDate: string
  current: number
  previous: number
}

/** A value per day against the same day of the period before, with the day's numbers under the finger or mouse */
export function TrendChart({
  points,
  format,
  floor,
}: {
  points: TrendPoint[]
  format: (v: number) => string
  /** The lowest the axis may end, so that few or no numbers don't give ticks like 0.25 orders */
  floor: number
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [hover, setHover] = useState<number | null>(null)
  const { cur, prev, max } = useMemo(() => {
    const cur = points.map((p) => p.current)
    const prev = points.map((p) => p.previous)
    return { cur, prev, max: niceMax(Math.max(...cur, ...prev, floor)) }
  }, [points, floor])

  const x = (i: number) => (points.length === 1 ? W / 2 : (i / (points.length - 1)) * W)
  const y = (v: number) => H - (v / max) * H
  const path = (values: number[]) => values.map((v, i) => `${i ? 'L' : 'M'}${x(i)},${y(v)}`).join('')
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max)
  const labelEvery = Math.ceil(points.length / 6)

  const onMove = (e: React.PointerEvent) => {
    const rect = ref.current!.getBoundingClientRect()
    const i = Math.round(((e.clientX - rect.left) / rect.width) * (points.length - 1))
    setHover(Math.max(0, Math.min(points.length - 1, i)))
  }

  const h = hover !== null ? points[hover] : undefined
  return (
    <div dir="ltr" className="flex gap-3">
      {/* Time runs from left to right in either language. Y axis labels, aligned with the gridlines */}
      <div
        className="relative w-16 shrink-0 text-right text-xs text-muted-foreground tabular-nums"
        style={{ height: H }}
      >
        {ticks.map((t) => (
          <span key={t} className="absolute right-0 -translate-y-1/2" style={{ top: y(t) }}>
            {format(t)}
          </span>
        ))}
      </div>
      <div className="min-w-0 flex-1">
        <div
          ref={ref}
          className="relative touch-none"
          style={{ height: H }}
          onPointerMove={onMove}
          onPointerDown={onMove}
          onPointerLeave={() => setHover(null)}
        >
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="size-full overflow-visible" aria-hidden>
            {ticks.map((t) => (
              <line
                key={t}
                x1={0}
                x2={W}
                y1={y(t)}
                y2={y(t)}
                className="stroke-foreground/10"
                vectorEffect="non-scaling-stroke"
              />
            ))}
            <path
              d={path(prev)}
              fill="none"
              strokeWidth={2}
              strokeDasharray="4 4"
              className="stroke-muted-foreground/60"
              vectorEffect="non-scaling-stroke"
            />
            <path d={`${path(cur)}L${x(points.length - 1)},${H}L${x(0)},${H}Z`} className="fill-brand/12" />
            <path
              d={path(cur)}
              fill="none"
              strokeWidth={2}
              strokeLinejoin="round"
              className="stroke-brand"
              vectorEffect="non-scaling-stroke"
            />
            {hover !== null && (
              <line
                x1={x(hover)}
                x2={x(hover)}
                y1={0}
                y2={H}
                className="stroke-foreground/30"
                vectorEffect="non-scaling-stroke"
              />
            )}
          </svg>
          {hover !== null && (
            // Marker as HTML so it stays round in the stretched SVG
            <span
              className="pointer-events-none absolute size-2.5 -translate-1/2 rounded-full bg-brand ring-2 ring-card"
              style={{ left: `${(x(hover) / W) * 100}%`, top: y(cur[hover]!) }}
            />
          )}
          {h && (
            <div
              className={cn(
                'pointer-events-none absolute top-0 z-10 min-w-44 rounded-lg bg-popover p-2.5 text-xs text-popover-foreground shadow-md shadow-card',
                hover! > points.length / 2 ? '-translate-x-[calc(100%+12px)]' : 'translate-x-3',
              )}
              style={{ left: `${(x(hover!) / W) * 100}%` }}
            >
              <TooltipRow color="bg-brand" label={dayLabel(h.date)} value={format(cur[hover!]!)} />
              <TooltipRow
                color="bg-muted-foreground/60"
                label={dayLabel(h.previousDate)}
                value={format(prev[hover!]!)}
              />
            </div>
          )}
        </div>
        <div className="relative mt-2 h-4 text-xs text-muted-foreground">
          {points.map((d, i) =>
            (points.length - 1 - i) % labelEvery === 0 ? (
              <span
                key={d.date}
                className={cn(
                  'absolute whitespace-nowrap',
                  i === 0 ? '' : i === points.length - 1 ? '-translate-x-full' : '-translate-x-1/2',
                  // The last label ends at the edge, so on phones the one before it would run into it
                  i === points.length - 1 - labelEvery && 'max-sm:hidden',
                )}
                style={{ left: `${(x(i) / W) * 100}%` }}
              >
                {dayLabel(d.date)}
              </span>
            ) : null,
          )}
        </div>
      </div>
    </div>
  )
}

function TooltipRow({ color, label, value }: { color: string; label: string; value: string }) {
  return (
    <div className="flex items-center gap-2 py-0.5">
      <span className={cn('size-2 rounded-full', color)} />
      <span className="text-muted-foreground">{label}</span>
      <span className="ml-auto pl-3 font-medium tabular-nums">{value}</span>
    </div>
  )
}
