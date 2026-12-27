import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { cn } from 'cn'
import { DataTable, columnHelper } from '@/components/admin/data-table'
import { useListParams } from '@/components/admin/list-params'
import { PageHeader } from '@/components/admin/page-header'
import { SearchInput } from '@/components/admin/search-input'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { formatDate } from '@/lib/format'
import { orpc, type Outputs } from '@/lib/orpc'
import { ManageShopDialog, ShopStatusBadge } from './manage-shop-dialog'
import { PlanIncome } from './plan-income'
import { PlatformOverview } from './platform-overview'

type PlatformShop = Outputs['admin']['platform']['shops']['items'][number]
type PlatformUser = Outputs['admin']['platform']['users']['items'][number]

const shopCol = columnHelper<PlatformShop>()
const shopColumns = [
  shopCol.accessor('name', {
    header: 'Shop',
    // On phones the status column is off-screen, so it shows here too
    cell: ({ row }) => (
      <span className="inline-flex flex-wrap items-center gap-2">
        {row.original.name}
        {row.original.status !== 'open' && (
          <span className="md:hidden">
            <ShopStatusBadge status={row.original.status} />
          </span>
        )}
      </span>
    ),
  }),
  shopCol.accessor('status', {
    header: 'Status',
    cell: (c) => <ShopStatusBadge status={c.getValue()} />,
    meta: { className: 'max-md:hidden' },
  }),
  shopCol.accessor('slug', {
    header: 'Slug',
    cell: (c) => <span className="text-muted-foreground">{c.getValue()}</span>,
  }),
  shopCol.accessor('ownerEmail', { header: 'Owner', cell: (c) => c.getValue() ?? '—' }),
  shopCol.accessor('members', { header: 'Staff', meta: { className: 'text-end tabular-nums' } }),
  shopCol.accessor('orders', { header: 'Orders', meta: { className: 'text-end tabular-nums' } }),
  shopCol.accessor('createdAt', {
    header: 'Created',
    cell: (c) => formatDate(c.getValue(), 'en'),
    meta: { className: 'text-end tabular-nums' },
  }),
]

const userCol = columnHelper<PlatformUser>()
const userColumns = [
  userCol.accessor('name', { header: 'Name' }),
  userCol.accessor('email', { header: 'Email' }),
  userCol.display({
    id: 'status',
    header: 'Status',
    cell: ({ row }) => (
      <div className="flex gap-1">
        {row.original.role === 'superadmin' && <Badge>Super admin</Badge>}
        {row.original.banned && <Badge variant="destructive">Banned</Badge>}
        {row.original.role !== 'superadmin' && !row.original.banned && (
          <span className="text-muted-foreground">Active</span>
        )}
      </div>
    ),
  }),
  userCol.accessor('shops', { header: 'Shops', meta: { className: 'text-end tabular-nums' } }),
  userCol.accessor('createdAt', {
    header: 'Signed up',
    cell: (c) => formatDate(c.getValue(), 'en'),
    meta: { className: 'text-end tabular-nums' },
  }),
]

const TABS = [
  { value: '', label: 'Overview' },
  { value: 'income', label: 'Income' },
  { value: 'shops', label: 'Shops' },
  { value: 'users', label: 'Users' },
] as const

// The owner's dashboard: how the platform does, and every shop and user on it (super admins)
export function PlatformDashboard() {
  const { filter } = useListParams()
  const tab = TABS.find((t) => t.value === filter('tab'))?.value ?? ''
  return (
    <div className="space-y-6">
      <PageHeader title="Owner dashboard" description="Only you can see this page." />
      <nav className="flex flex-wrap gap-2" aria-label="Owner dashboard">
        {TABS.map((t) => (
          // A search or filter belongs to its own list, so it doesn't follow to the next tab
          <Link
            key={t.label}
            to="/admin/platform"
            search={{ tab: t.value || undefined }}
            aria-current={tab === t.value ? 'page' : undefined}
            className={cn(buttonVariants({ variant: tab === t.value ? 'default' : 'outline' }), 'h-11 px-4')}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {tab === 'income' ? (
        <PlanIncome />
      ) : tab === 'shops' ? (
        <ShopsTable />
      ) : tab === 'users' ? (
        <UsersTable />
      ) : (
        <PlatformOverview />
      )}
    </div>
  )
}

const STATUS_FILTERS = [
  { value: '', label: 'All' },
  { value: 'open', label: 'Open' },
  { value: 'unpaid', label: 'Not paid' },
  { value: 'paused', label: 'Paused' },
  { value: 'closed', label: 'Closed' },
  { value: 'no-orders', label: 'No orders yet' },
] as const

function ShopsTable() {
  const { page, pageSize, search, range, setPage, setSearch, filter, setFilter } = useListParams()
  const shown = STATUS_FILTERS.find((f) => f.value === filter('status'))?.value ?? ''
  const withoutOrders = shown === 'no-orders' || undefined
  const status = shown === 'no-orders' ? undefined : shown || undefined
  const [managing, setManaging] = useState<PlatformShop | null>(null)
  const { data, error, isPending } = useQuery({
    ...orpc.admin.platform.shops.queryOptions({
      input: { ...range, search: search || undefined, status, withoutOrders },
    }),
    placeholderData: keepPreviousData,
  })
  return (
    <div className="space-y-4">
      <SearchInput value={search} onSearch={setSearch} placeholder="Search by shop, address or owner’s email" />
      <div className="flex flex-wrap gap-2" role="group" aria-label="Show shops">
        {STATUS_FILTERS.map((f) => (
          <Button
            key={f.label}
            variant={shown === f.value ? 'default' : 'outline'}
            className="h-11 px-4"
            aria-pressed={shown === f.value}
            onClick={() => setFilter('status', f.value)}
          >
            {f.label}
          </Button>
        ))}
      </div>
      <DataTable
        columns={shopColumns}
        data={data?.items}
        getRowId={(s) => s.id}
        isPending={isPending}
        error={error}
        empty={
          search
            ? `No shops match “${search}”.`
            : withoutOrders
              ? 'Every shop has had an order.'
              : status
                ? `No ${status} shops.`
                : 'No shops yet.'
        }
        pagination={{ page, pageSize, total: data?.total, onPageChange: setPage }}
        onRowClick={setManaging}
        selectable={false}
      />
      {managing && <ManageShopDialog key={managing.id} shop={managing} onClose={() => setManaging(null)} />}
    </div>
  )
}

function UsersTable() {
  const { page, pageSize, search, range, setPage, setSearch } = useListParams()
  const { data, error, isPending } = useQuery({
    ...orpc.admin.platform.users.queryOptions({ input: { ...range, search: search || undefined } }),
    placeholderData: keepPreviousData,
  })
  return (
    <div className="space-y-4">
      <SearchInput value={search} onSearch={setSearch} placeholder="Search by name or email" />
      <DataTable
        columns={userColumns}
        data={data?.items}
        getRowId={(u) => u.id}
        isPending={isPending}
        error={error}
        empty={search ? `No users match “${search}”.` : 'No users yet.'}
        pagination={{ page, pageSize, total: data?.total, onPageChange: setPage }}
      />
    </div>
  )
}
