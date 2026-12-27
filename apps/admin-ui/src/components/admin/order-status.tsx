import type { FinancialStatus, FulfillmentStatus } from '@shopnex/orders/schema'
import { Badge } from '@/components/ui/badge'
import { tr } from '@/lib/tr'

// Payment and delivery are shown separately, in the words the order page's buttons use
const financial: Record<FinancialStatus, { label: string; variant: 'default' | 'secondary' | 'outline' }> = {
  pending: { label: 'Unpaid', variant: 'secondary' },
  authorized: { label: 'Authorized', variant: 'secondary' },
  partially_paid: { label: 'Partially paid', variant: 'secondary' },
  paid: { label: 'Paid', variant: 'default' },
  partially_refunded: { label: 'Partially refunded', variant: 'outline' },
  refunded: { label: 'Refunded', variant: 'outline' },
  voided: { label: 'Voided', variant: 'outline' },
}

const fulfillment: Record<FulfillmentStatus, { label: string; variant: 'default' | 'secondary' | 'outline' }> = {
  unfulfilled: { label: 'Not sent', variant: 'secondary' },
  partially_fulfilled: { label: 'Partly sent', variant: 'secondary' },
  fulfilled: { label: 'Sent', variant: 'outline' },
}

export function FinancialStatusBadge({ status }: { status: FinancialStatus }) {
  const { label, variant } = financial[status]
  return <Badge variant={variant}>{tr(label)}</Badge>
}

export function FulfillmentStatusBadge({ status }: { status: FulfillmentStatus }) {
  const { label, variant } = fulfillment[status]
  return <Badge variant={variant}>{tr(label)}</Badge>
}

type Delivery = {
  fulfillmentStatus: FulfillmentStatus
  cancelledAt: Date | string | null
  confirmedAt?: Date | string | null
  deliveredAt?: Date | string | null
  returnedAt?: Date | string | null
}

/** How far the parcel is: the last step recorded for it */
export function DeliveryBadge({ order }: { order: Delivery }) {
  if (order.cancelledAt) return <Badge variant="destructive">{tr('Cancelled')}</Badge>
  if (order.returnedAt) return <Badge variant="destructive">{tr('Returned')}</Badge>
  if (order.deliveredAt) return <Badge className="bg-growth/12 text-growth">{tr('Delivered')}</Badge>
  if (order.fulfillmentStatus === 'unfulfilled' && order.confirmedAt)
    return <Badge variant="secondary">{tr('Confirmed')}</Badge>
  return <FulfillmentStatusBadge status={order.fulfillmentStatus} />
}

/** Payment + fulfillment, or just "Cancelled" */
export function OrderStatusBadges({ order }: { order: Delivery & { financialStatus: FinancialStatus } }) {
  return (
    <span className="inline-flex flex-wrap gap-1">
      {order.cancelledAt && <Badge variant="destructive">{tr('Cancelled')}</Badge>}
      <FinancialStatusBadge status={order.financialStatus} />
      {!order.cancelledAt && <DeliveryBadge order={order} />}
    </span>
  )
}
