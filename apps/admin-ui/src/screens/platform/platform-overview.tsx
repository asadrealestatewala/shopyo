import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { CircleAlertIcon, CircleCheckIcon, CircleHelpIcon, CircleXIcon, RefreshCwIcon } from 'lucide-react'
import { useState } from 'react'
import { cn } from 'cn'
import { useListParams } from '@/components/admin/list-params'
import { StatTile, change } from '@/components/admin/stat-tile'
import { TrendChart, TrendLegend } from '@/components/admin/trend-chart'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { formatMoney } from '@/lib/money'
import { orpc, type Outputs } from '@/lib/orpc'
import { healthChecks, healthHeadline, type HealthState } from './health-checks'

type Overview = Outputs['admin']['platform']['overview']
type Day = Overview['series'][number]

const RANGES = [7, 30, 90]
const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone

type Metric = 'orders' | 'shops' | 'users'
const METRICS: Record<Metric, { label: string; current: (d: Day) => number; previous: (d: Day) => number }> = {
  orders: { label: 'Orders', current: (d) => d.orders, previous: (d) => d.previousOrders },
  shops: { label: 'New shops', current: (d) => d.shops, previous: (d) => d.previousShops },
  users: { label: 'New users', current: (d) => d.users, previous: (d) => d.previousUsers },
}
const METRIC_KEYS = Object.keys(METRICS) as Metric[]

const count = (n: number) => n.toLocaleString('en')

/** How Shopyo itself is doing: whether it works, what it earns, who uses it and what happens in the shops */
export function PlatformOverview() {
  const { filter, setFilter } = useListParams()
  const days = RANGES.find((r) => String(r) === filter('range')) ?? 30
  const { data, error } = useQuery({
    ...orpc.admin.platform.overview.queryOptions({ input: { days, timezone } }),
    placeholderData: keepPreviousData,
  })
  return (
    <div className="space-y-6">
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <HealthCard />
        <IncomeCard />
      </div>
      {error ? (
        <p className="text-sm text-destructive">Couldn’t load the numbers: {error.message}</p>
      ) : (
        <>
          <People data={data} />
          <Activity data={data} days={days} onDays={(d) => setFilter('range', d === 30 ? '' : String(d))} />
          <SellerSales data={data} days={days} />
        </>
      )}
    </div>
  )
}

const STATES: Record<HealthState, { icon: typeof CircleCheckIcon; className: string; label: string }> = {
  good: { icon: CircleCheckIcon, className: 'text-growth', label: 'Working' },
  look: { icon: CircleAlertIcon, className: 'text-foreground', label: 'Needs a look' },
  bad: { icon: CircleXIcon, className: 'text-loss', label: 'Problem' },
  unknown: { icon: CircleHelpIcon, className: 'text-muted-foreground', label: 'Not known' },
}

function HealthCard() {
  const { data, error, isFetching, refetch } = useQuery({
    ...orpc.admin.platform.health.queryOptions(),
    refetchInterval: 60_000,
  })
  const checks = data && healthChecks(data)
  return (
    <Card>
      <CardHeader>
        <CardTitle>Health</CardTitle>
        <CardDescription role="status">
          {error ? 'Couldn’t check right now' : checks ? healthHeadline(checks) : 'Checking…'}
        </CardDescription>
        <CardAction>
          <Button variant="outline" className="h-11" disabled={isFetching} onClick={() => void refetch()}>
            <RefreshCwIcon className={cn(isFetching && 'motion-safe:animate-spin')} aria-hidden />
            Check again
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        {error ? (
          <p className="text-sm text-destructive">{error.message}</p>
        ) : !checks ? (
          <Skeleton className="h-72 w-full" />
        ) : (
          <ul className="space-y-3 text-sm">
            {checks.map(({ name, state, detail }) => {
              const { icon: Icon, className, label } = STATES[state]
              return (
                <li key={name} className="flex gap-3">
                  <Icon className={cn('mt-0.5 size-4 shrink-0', className)} aria-label={label} role="img" />
                  <div className="min-w-0">
                    <div className="font-medium">{name}</div>
                    <div className="text-muted-foreground">{detail}</div>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}

function IncomeCard() {
  const { data, error } = useQuery(orpc.admin.platform.plan.queryOptions())
  const tiles = [
    { name: 'MRR', value: data?.mrrMinor, meaning: 'Income every month' },
    { name: 'ARR', value: data?.arrMinor, meaning: 'Income every year' },
  ]
  return (
    <Card>
      <CardHeader>
        <CardTitle>Shopyo’s income</CardTitle>
        <CardDescription>What sellers pay you for Shopyo</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {error ? (
          <p className="text-sm text-destructive">{error.message}</p>
        ) : (
          <dl className="grid grid-cols-2 gap-3">
            {tiles.map(({ name, value, meaning }) => (
              <div key={name}>
                <dt className="text-sm font-medium">{name}</dt>
                {data ? (
                  <dd className="mt-1 text-2xl font-semibold tabular-nums">
                    {formatMoney(value!, data.price.currency)}
                  </dd>
                ) : (
                  <dd>
                    <Skeleton className="mt-1 h-8 w-24" />
                  </dd>
                )}
                <dd className="mt-1 text-sm text-muted-foreground">{meaning}</dd>
              </div>
            ))}
          </dl>
        )}
        {data && (
          <p className="text-sm text-muted-foreground">
            {data.payingShops
              ? `From ${count(data.payingShops)} ${data.payingShops === 1 ? 'shop' : 'shops'} with a payment you confirmed. Free days don’t count.`
              : data.enabledAt
                ? 'No shop has paid yet. Free days don’t count.'
                : 'Nobody pays Shopyo yet, because charging is switched off.'}
          </p>
        )}
        <Link
          to="/admin/platform"
          search={{ tab: 'income' }}
          className="inline-flex min-h-11 items-center text-sm font-medium underline"
        >
          {data?.waiting
            ? `Check ${count(data.waiting)} waiting ${data.waiting === 1 ? 'payment' : 'payments'}`
            : 'Price and payments'}
        </Link>
      </CardContent>
    </Card>
  )
}

function People({ data }: { data: Overview | undefined }) {
  const shops = data?.shops
  const status = shops && [
    `${count(shops.open)} open`,
    ...(shops.unpaid ? [`${count(shops.unpaid)} not paid`] : []),
    ...(shops.paused ? [`${count(shops.paused)} paused`] : []),
    ...(shops.closed ? [`${count(shops.closed)} closed`] : []),
  ]
  const totals = [
    { label: 'Users', value: data?.users, tab: 'users', note: 'Everyone with an account' },
    { label: 'Shops', value: shops?.total, tab: 'shops', note: status?.join(', ') },
    {
      label: 'Shops with no orders yet',
      value: data?.shopsWithoutOrders,
      tab: 'shops',
      status: 'no-orders',
      note: 'They may need your help',
    },
  ]
  return (
    <section className="space-y-3" aria-label="Users and shops">
      <h2 className="text-lg font-semibold">Users and shops</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        {totals.map((t) => (
          <Link
            key={t.label}
            to="/admin/platform"
            search={{ tab: t.tab, status: t.status }}
            className="rounded-xl bg-card p-4 shadow-card transition-colors hover:bg-muted/50"
          >
            <div className="text-sm text-muted-foreground">{t.label}</div>
            {t.value === undefined ? (
              <Skeleton className="mt-1 h-8 w-16" />
            ) : (
              <div className="mt-1 text-2xl font-semibold tabular-nums">{count(t.value)}</div>
            )}
            <div className="mt-1 text-sm text-muted-foreground">{t.note}</div>
          </Link>
        ))}
      </div>
    </section>
  )
}

function Activity({
  data,
  days,
  onDays,
}: {
  data: Overview | undefined
  days: number
  onDays: (days: number) => void
}) {
  const [metric, setMetric] = useState<Metric>('orders')
  const { label, current, previous } = METRICS[metric]
  const total = (m: Metric, period: 'current' | 'previous') =>
    data!.series.reduce((sum, d) => sum + METRICS[m][period](d), 0)
  return (
    <section className="space-y-3" aria-label="Activity">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Activity</h2>
        <div className="flex gap-1" role="group" aria-label="Date range">
          {RANGES.map((r) => (
            <Button
              key={r}
              variant={r === days ? 'secondary' : 'ghost'}
              className="h-11 px-3"
              aria-pressed={r === days}
              onClick={() => onDays(r)}
            >
              {r} days
            </Button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {METRIC_KEYS.map((m) => (
          <StatTile
            key={m}
            label={METRICS[m].label}
            value={data && count(total(m, 'current'))}
            change={data && change(total(m, 'current'), total(m, 'previous'))}
            selected={metric === m}
            onSelect={() => setMetric(m)}
          />
        ))}
        <div className="rounded-xl bg-card p-4 shadow-card">
          <div className="text-sm text-muted-foreground">Shops that got an order</div>
          {data ? (
            <div className="mt-1 text-xl font-semibold tabular-nums xl:text-2xl">{count(data.activeShops)}</div>
          ) : (
            <Skeleton className="mt-1 h-7 w-24" />
          )}
        </div>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>{label} per day</CardTitle>
          <TrendLegend />
        </CardHeader>
        <CardContent>
          {data ? (
            <TrendChart
              points={data.series.map((d) => ({
                date: d.date,
                previousDate: d.previousDate,
                current: current(d),
                previous: previous(d),
              }))}
              format={count}
              floor={4}
            />
          ) : (
            <Skeleton className="h-64 w-full" />
          )}
        </CardContent>
      </Card>
    </section>
  )
}

function SellerSales({ data, days }: { data: Overview | undefined; days: number }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Your sellers’ sales, last {days} days</CardTitle>
        <CardDescription>
          This money belongs to your sellers, not to Shopyo. It counts every shop, test shops too. Cancelled, returned
          and refunded orders are left out.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {!data ? (
          <Skeleton className="h-12 w-full" />
        ) : data.sellerSales.length === 0 ? (
          <p className="text-sm text-muted-foreground">No sales in this time yet.</p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.sellerSales.map((s) => (
              <li key={s.currency}>
                <div className="text-2xl font-semibold tabular-nums">{formatMoney(s.salesCents, s.currency)}</div>
                <div className="text-sm text-muted-foreground">
                  {count(s.orders)} {s.orders === 1 ? 'order' : 'orders'} ·{' '}
                  {formatMoney(s.previousSalesCents, s.currency)} in the {days} days before
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
