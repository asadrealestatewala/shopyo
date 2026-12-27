import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ChevronRightIcon, PackageIcon } from 'lucide-react'
import { useState } from 'react'
import { cn } from 'cn'
import { useListParams } from '@/components/admin/list-params'
import { PageHeader } from '@/components/admin/page-header'
import { StatTile, change, formatPercent } from '@/components/admin/stat-tile'
import { TrendChart, TrendLegend } from '@/components/admin/trend-chart'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { formatMoney } from '@/lib/money'
import { orpc, type Outputs } from '@/lib/orpc'
import { GettingStarted } from './getting-started'
import { tr } from '@/lib/tr'

type Overview = Outputs['admin']['analytics']['overview']
type Day = Overview['series'][number]

const RANGES = [{ days: 7 }, { days: 30 }, { days: 90 }]

// Metrics the chart can plot; picked by clicking their tile
type Metric = 'sales' | 'orders' | 'aov'
const METRICS: Record<Metric, { label: string; current: (d: Day) => number; previous: (d: Day) => number }> = {
  sales: { label: 'Total sales', current: (d) => d.salesCents, previous: (d) => d.previousSalesCents },
  orders: { label: 'Orders', current: (d) => d.orders, previous: (d) => d.previousOrders },
  aov: {
    label: 'Average order value',
    current: (d) => (d.orders ? d.salesCents / d.orders : 0),
    previous: (d) => (d.previousOrders ? d.previousSalesCents / d.previousOrders : 0),
  },
}

const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone

export function HomeDashboard({ currency, shopId }: { currency: string; shopId: string }) {
  const { filter, setFilter } = useListParams()
  const days = RANGES.find((r) => String(r.days) === filter('range'))?.days ?? 30
  const [metric, setMetric] = useState<Metric>('sales')
  const { data, error, isPending } = useQuery(orpc.admin.analytics.overview.queryOptions({ input: { days, timezone } }))

  const money = (cents: number) => formatMoney(Math.round(cents), currency)
  const format = (m: Metric, v: number) => (m === 'orders' ? v.toLocaleString('en') : money(v))

  return (
    <div className="space-y-6">
      <PageHeader
        title={tr('Home')}
        actions={
          <div className="flex gap-1" role="group" aria-label={tr('Date range')}>
            {RANGES.map((r) => (
              <Button
                key={r.days}
                size="sm"
                variant={r.days === days ? 'secondary' : 'ghost'}
                aria-pressed={r.days === days}
                onClick={() => setFilter('range', r.days === 30 ? '' : String(r.days))}
              >
                {tr('{days} days', { days: r.days })}
              </Button>
            ))}
          </div>
        }
      />

      <GettingStarted shopId={shopId} currency={currency} />

      {error ? (
        <p className="text-sm text-destructive">
          {tr('Couldn’t load analytics: {message}', { message: error.message })}
        </p>
      ) : (
        <>
          {data && <Attention attention={data.attention} />}

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {(['sales', 'orders', 'aov'] as const).map((m) => (
              <StatTile
                key={m}
                label={tr(METRICS[m].label)}
                value={data && format(m, totalOf(data, m, 'current'))}
                change={data && change(totalOf(data, m, 'current'), totalOf(data, m, 'previous'))}
                selected={metric === m}
                onSelect={() => setMetric(m)}
              />
            ))}
            <StatTile
              label={tr('Returning customers')}
              value={data && formatPercent(data.current.returningCustomerRate)}
              change={data && change(data.current.returningCustomerRate, data.previous.returningCustomerRate)}
            />
          </div>

          <Card>
            <CardHeader>
              <CardTitle>{tr('{label} over time', { label: tr(METRICS[metric].label) })}</CardTitle>
              <TrendLegend />
            </CardHeader>
            <CardContent>
              {isPending ? (
                <Skeleton className="h-64 w-full" />
              ) : (
                <TrendChart
                  points={data!.series.map((d) => ({
                    date: d.date,
                    previousDate: d.previousDate,
                    current: METRICS[metric].current(d),
                    previous: METRICS[metric].previous(d),
                  }))}
                  format={(v) => format(metric, v)}
                  floor={
                    metric === 'orders'
                      ? 4
                      : totalOf(data!, metric, 'current') + totalOf(data!, metric, 'previous') > 0
                        ? 100
                        : 10_000
                  }
                />
              )}
            </CardContent>
          </Card>

          {data && <Delivery delivery={data.delivery} days={days} />}

          <Card>
            <CardHeader>
              <CardTitle>{tr('Top products')}</CardTitle>
            </CardHeader>
            <CardContent>
              {isPending ? (
                <Skeleton className="h-40 w-full" />
              ) : data!.topProducts.length === 0 ? (
                <p className="text-sm text-muted-foreground">{tr('No sales in this period yet.')}</p>
              ) : (
                <TopProducts products={data!.topProducts} money={money} />
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}

function totalOf(data: Overview, metric: Metric, period: 'current' | 'previous') {
  const t = data[period]
  return metric === 'sales' ? t.salesCents : metric === 'orders' ? t.orders : t.averageOrderCents
}

function Attention({ attention }: { attention: Overview['attention'] }) {
  const items = [
    { count: attention.toCheck, label: 'paid, to check', view: 'payments' },
    { count: attention.unconfirmed, label: 'to confirm', view: 'confirm' },
    { count: attention.unfulfilled, label: 'to send', view: 'unfulfilled' },
    { count: attention.unpaid, label: 'awaiting payment', view: 'unpaid' },
  ].filter((i) => i.count > 0)
  if (!items.length) return null
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((i) => (
        <Link
          key={i.view}
          to="/admin/orders"
          search={{ view: i.view }}
          className="inline-flex items-center gap-1.5 rounded-full bg-card min-h-11 px-3 py-1.5 text-sm shadow-card hover:bg-muted"
        >
          <span className="font-medium tabular-nums">
            {i.count === 1 ? tr('1 order') : tr('{count} orders', { count: i.count })}
          </span>
          <span className="text-muted-foreground">{tr(i.label)}</span>
          <ChevronRightIcon className="size-4 text-muted-foreground" />
        </Link>
      ))}
    </div>
  )
}

/** Parcels that arrived against those that came back, once the shop records either */
function Delivery({
  delivery: { delivered, returned, waiting },
  days,
}: {
  delivery: Overview['delivery']
  days: number
}) {
  const total = delivered + returned
  if (!total && !waiting) return null
  const results = [
    { label: tr('Delivered'), count: delivered, view: 'delivered', color: 'bg-growth', text: 'text-growth' },
    { label: tr('Returned'), count: returned, view: 'returned', color: 'bg-loss', text: 'text-loss' },
  ]
  return (
    <Card>
      <CardHeader>
        <CardTitle>{tr('Delivered and returned')}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {total > 0 && (
          <>
            <div className="flex h-3 gap-0.5 overflow-hidden rounded-full" aria-hidden>
              {results
                .filter((r) => r.count > 0)
                .map((r) => (
                  <span key={r.view} className={r.color} style={{ flexGrow: r.count }} />
                ))}
            </div>
            <div className="grid grid-cols-2 gap-3">
              {results.map((r) => (
                <Link
                  key={r.view}
                  to="/admin/orders"
                  search={{ view: r.view }}
                  className="min-h-11 rounded-lg p-2 hover:bg-muted"
                >
                  <span className={cn('block text-xl font-semibold tabular-nums', r.text)}>{r.count}</span>
                  <span className="text-muted-foreground">
                    {r.label} · {formatPercent(r.count / total)}
                  </span>
                </Link>
              ))}
            </div>
          </>
        )}
        <p className="text-muted-foreground">
          {total > 0 && tr('Parcels you marked in the last {days} days. ', { days })}
          {waiting > 0 && (
            <Link
              to="/admin/orders"
              search={{ view: 'sent' }}
              className="inline-flex min-h-11 items-center text-foreground underline underline-offset-4"
            >
              {tr('{waiting} with no result yet', {
                waiting: waiting === 1 ? tr('1 order is sent') : tr('{waiting} orders are sent', { waiting }),
              })}
            </Link>
          )}
          {!total && '. Open an order and mark it as delivered or returned to see your numbers here.'}
        </p>
      </CardContent>
    </Card>
  )
}

function TopProducts({ products, money }: { products: Overview['topProducts']; money: (cents: number) => string }) {
  const max = products[0]?.salesCents || 1
  return (
    <ul className="space-y-3">
      {products.map((p) => {
        const content = (
          <>
            <div className="relative flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted">
              <PackageIcon className="size-4 text-muted-foreground" />
              {p.imageUrl && (
                <img
                  src={p.imageUrl}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 size-full object-cover"
                  // A dead image link falls back to the icon behind it
                  onError={(e) => (e.currentTarget.style.display = 'none')}
                />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-3">
                <span className="truncate font-medium">{p.title}</span>
                <span className="shrink-0 tabular-nums">{money(p.salesCents)}</span>
              </div>
              <div className="mt-1 flex items-center gap-3">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full bg-brand" style={{ width: `${(p.salesCents / max) * 100}%` }} />
                </div>
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                  {p.units === 1 ? tr('1 unit') : tr('{units} units', { units: p.units })}
                </span>
              </div>
            </div>
          </>
        )
        return (
          <li key={p.productId ?? p.title}>
            {p.productId ? (
              <Link
                to="/admin/products/$id"
                params={{ id: p.productId }}
                className="-m-1.5 flex items-center gap-3 rounded-lg p-1.5 hover:bg-muted/50"
              >
                {content}
              </Link>
            ) : (
              <div className="flex items-center gap-3">{content}</div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
