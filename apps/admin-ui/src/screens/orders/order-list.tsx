import { Link } from '@tanstack/react-router'
import { PlusIcon, ShoppingCartIcon } from 'lucide-react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { cn } from 'cn'
import { DataTable, columnHelper } from '@/components/admin/data-table'
import { useListParams } from '@/components/admin/list-params'
import { DeliveryBadge, FinancialStatusBadge } from '@/components/admin/order-status'
import { EmptyState } from '@/components/admin/empty-state'
import { PageHeader } from '@/components/admin/page-header'
import { SearchInput } from '@/components/admin/search-input'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { formatDate, orderName } from '@/lib/format'
import { formatMoney } from '@/lib/money'
import { client, orpc, type Inputs, type Outputs } from '@/lib/orpc'
import { ExportOrdersDialog } from './export-orders'
import { ImportOrdersDialog } from './import-orders'
import { tr } from '@/lib/tr'

type Order = Outputs['admin']['orders']['list']['items'][number]

/** How far the parcel is, and what to know about the customer before sending it */
function DeliveryBadges({ order, className }: { order: Order; className: string }) {
  return (
    <span className={cn('flex gap-1', className)}>
      <DeliveryBadge order={order} />
      {!!order.checks?.refused && <Badge className="bg-loss/10 text-loss">{tr('Refused before')}</Badge>}
      {!!order.checks?.duplicates.length && (
        <Badge className="bg-marigold/25 text-foreground">{tr('Ordered twice?')}</Badge>
      )}
    </span>
  )
}

const col = columnHelper<Order>()
// The channel column only appears once the shop has more than one
const columnsFor = (channels: { id: string; name: string }[] | undefined) => [
  col.accessor('orderNumber', { header: tr('Order'), cell: (c) => orderName(c.getValue()) }),
  col.accessor('createdAt', {
    header: tr('Date'),
    cell: (c) => formatDate(c.getValue()),
    meta: { className: 'tabular-nums' },
  }),
  col.accessor('email', {
    header: tr('Customer'),
    cell: ({ row: { original: o } }) => (
      <>
        {o.customerName ?? o.email}
        {/* On phones the delivery column is out of sight to the right */}
        <DeliveryBadges order={o} className="mt-1 flex-col items-start md:hidden" />
      </>
    ),
  }),
  ...(channels && channels.length > 1
    ? [
        col.accessor('channelId', {
          header: tr('Channel'),
          cell: ({ row: { original: o } }) => channels.find((c) => c.id === o.channelId)?.name ?? '—',
        }),
      ]
    : []),
  col.accessor('financialStatus', {
    header: tr('Payment'),
    cell: ({ row: { original: o } }) => <FinancialStatusBadge status={o.financialStatus} />,
  }),
  col.accessor('fulfillmentStatus', {
    header: tr('Delivery'),
    cell: ({ row: { original: o } }) => <DeliveryBadges order={o} className="flex-wrap" />,
  }),
  col.accessor('totalCents', {
    header: tr('Total'),
    cell: (c) => formatMoney(c.getValue(), c.row.original.currency),
    meta: { className: 'text-end tabular-nums' },
  }),
]

type ListFilters = Omit<Inputs['admin']['orders']['list'], 'limit' | 'offset' | 'search' | 'customerId'>

// Shopify's default order views
const VIEWS: { key: string; label: string; filters: ListFilters; empty: string }[] = [
  { key: '', label: 'All', filters: {}, empty: 'No orders yet. Orders placed at checkout show up here.' },
  {
    key: 'confirm',
    label: 'To confirm',
    filters: { confirmed: false, fulfillmentStatus: 'unfulfilled', financialStatus: 'pending', cancelled: false },
    empty: 'No orders waiting for the customer’s yes.',
  },
  {
    key: 'payments',
    label: 'Payments to check',
    filters: { paymentClaimed: true },
    empty: 'No payments to check.',
  },
  {
    key: 'unpaid',
    label: 'Unpaid',
    filters: { financialStatus: 'pending', cancelled: false },
    empty: 'No unpaid orders.',
  },
  {
    key: 'unfulfilled',
    label: 'To send',
    filters: { fulfillmentStatus: 'unfulfilled', cancelled: false },
    empty: 'Nothing to send.',
  },
  { key: 'sent', label: 'On the way', filters: { delivery: 'sent' }, empty: 'No parcels on the way.' },
  { key: 'delivered', label: 'Delivered', filters: { delivery: 'delivered' }, empty: 'No orders marked as delivered.' },
  { key: 'returned', label: 'Returned', filters: { delivery: 'returned' }, empty: 'No parcels came back.' },
  { key: 'cancelled', label: 'Cancelled', filters: { cancelled: true }, empty: 'No cancelled orders.' },
]

export function OrderList() {
  const { page, pageSize, search, range, setPage, setSearch, filter, setFilter } = useListParams()
  const channels = useQuery(orpc.admin.channels.list.queryOptions())
  const columns = useMemo(() => columnsFor(channels.data), [channels.data])
  const view = VIEWS.find((v) => v.key === filter('view')) ?? VIEWS[0]!
  const { data, error, isPending } = useQuery({
    ...orpc.admin.orders.list.queryOptions({ input: { ...range, ...view.filters, search: search || undefined } }),
    // Keep the current page visible while the next one loads
    placeholderData: keepPreviousData,
  })

  return (
    <div className="space-y-4">
      <PageHeader
        title={tr('Orders')}
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" render={<Link to="/admin/orders/abandoned" />}>
              {tr('Abandoned checkouts')}
            </Button>
            <ImportOrdersDialog />
            <ExportOrdersDialog />
            <Button render={<Link to="/admin/orders/new" />}>
              <PlusIcon /> {tr('Create order')}
            </Button>
          </div>
        }
      />
      <div className="flex flex-wrap gap-1" role="group" aria-label={tr('Order views')}>
        {VIEWS.map((v) => (
          <Button
            key={v.key || 'all'}
            size="sm"
            className="max-md:min-h-11"
            variant={v === view ? 'secondary' : 'ghost'}
            aria-pressed={v === view}
            onClick={() => setFilter('view', v.key)}
          >
            {tr(v.label)}
          </Button>
        ))}
      </div>
      <SearchInput value={search} onSearch={setSearch} placeholder={tr('Search by order number, email or customer')} />
      <DataTable
        countKey={search || view.key ? undefined : 'orders'}
        columns={columns}
        data={data?.items}
        getRowId={(o) => o.id}
        rowLink={(o) => ({ to: '/admin/orders/$id', params: { id: o.id } })}
        isPending={isPending}
        error={error}
        empty={search ? tr('No orders match “{search}”.', { search }) : view.empty}
        blank={
          search || view.key ? undefined : (
            <EmptyState icon={ShoppingCartIcon} title={tr('Your orders will show up here')}>
              {tr('When a customer checks out, the order appears in this list.')}
            </EmptyState>
          )
        }
        pagination={{ page, pageSize, total: data?.total, onPageChange: setPage }}
        bulkDelete={{
          entity: 'order',
          remove: (ids) => client.admin.orders.deleteMany({ ids }),
          invalidate: orpc.admin.orders.key(),
        }}
      />
    </div>
  )
}
