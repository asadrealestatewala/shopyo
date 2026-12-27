// Order page, in the steps card: an unpaid order the customer pays by transfer. Shows the transaction ID they typed and
// asks the seller to find the money in their own account before marking the order as paid.
import { useMutation, useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { CheckIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatDateTime, orderName } from '@/lib/format'
import { orpc, type Outputs } from '@/lib/orpc'
import { useOrderAction } from './use-order-action'
import { tr } from '@/lib/tr'

type Order = Outputs['admin']['orders']['get']

export function TransferCheck({ order }: { order: Order }) {
  const run = useOrderAction()
  const pay = useMutation(orpc.admin.orders.markAsPaid.mutationOptions())
  const reference = order.paymentReference
  const used = useQuery({
    ...orpc.admin.orders.sameReference.queryOptions({ input: { id: order.id } }),
    enabled: Boolean(reference),
  })
  const account = [order.paymentTransfer?.bankName ?? order.paymentMethodName, order.paymentTransfer?.accountNumber]
    .filter(Boolean)
    .join(' ')
  return (
    <div className="space-y-3">
      {reference ? (
        <div className="space-y-1 rounded-lg bg-muted p-3">
          <p className="text-muted-foreground">{tr('The customer says they paid. Transaction ID:')}</p>
          <p className="text-lg font-semibold break-words select-all">
            <bdi>{reference}</bdi>
          </p>
          {order.paymentReferenceAt && (
            <p className="text-xs text-muted-foreground">
              {tr('Typed {paymentReferenceAt}', { paymentReferenceAt: formatDateTime(order.paymentReferenceAt) })}
            </p>
          )}
        </div>
      ) : (
        <p className="text-muted-foreground">{tr('The customer hasn’t typed a transaction ID yet.')}</p>
      )}
      {!!used.data?.length && (
        <div className="rounded-lg bg-loss/8 p-3">
          <p className="font-medium text-loss">{tr('This transaction ID is on another order too')}</p>
          <p>
            {used.data.map((o, i) => (
              <span key={o.id}>
                {i > 0 && ', '}
                <Link
                  to="/admin/orders/$id"
                  params={{ id: o.id }}
                  className="-my-3 inline-block py-3 font-medium underline underline-offset-4"
                >
                  {orderName(o.orderNumber)}
                </Link>
              </span>
            ))}
            {tr('. Check that you were paid for each one.')}
          </p>
        </div>
      )}
      <p>
        {tr('Look for the money in')}{' '}
        {account ? <bdi className="font-medium break-words">{account}</bdi> : tr('your account')}{' '}
        {tr('first. A transaction ID or a screenshot alone doesn’t prove it arrived.')}
      </p>
      <Button
        className="min-h-11 w-full sm:w-auto"
        variant={reference ? 'default' : 'outline'}
        disabled={pay.isPending}
        onClick={() => run(pay.mutateAsync({ id: order.id }), 'Order marked as paid')}
      >
        <CheckIcon />
        {tr('The money arrived')}
      </Button>
    </div>
  )
}
