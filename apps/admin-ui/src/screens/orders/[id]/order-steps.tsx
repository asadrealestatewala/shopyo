// Order page, first card: where the order is (confirmed, sent, delivered or returned), what to know about the customer before
// sending, and the next thing to do. The warnings only inform: every step stays open to the seller.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { CheckIcon, CopyIcon, TriangleAlertIcon, Undo2Icon, XIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { cn } from 'cn'
import { fulfillOrderInput } from '@shopnex/orders/contract'
import { RETURN_REASONS, type ReturnReason } from '@shopnex/orders/schema'
import { waitsForTransfer } from '@shopnex/orders/messages'
import { FormError, TextField, setServerError, useZodForm } from '@/components/admin/form'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { formatDate, orderName } from '@/lib/format'
import { formatMoney } from '@/lib/money'
import { orpc, type Outputs } from '@/lib/orpc'
import { useOrderAction } from './use-order-action'
import { TransferCheck } from './transfer-check'
import { WhatsappMessage } from './whatsapp-message'
import { tr } from '@/lib/tr'

type Order = Outputs['admin']['orders']['get']
type Checks = NonNullable<Outputs['admin']['orders']['checks']>

const reasonLabel: Record<ReturnReason, string> = {
  refused: 'Customer refused it',
  unreachable: 'Customer couldn’t be reached',
  address: 'Wrong or missing address',
  damaged: 'Damaged on the way',
  other: 'Something else',
}

const isUnpaid = (order: Order) => order.financialStatus === 'pending' || order.financialStatus === 'partially_paid'

export function OrderSteps({ order }: { order: Order }) {
  const waiting = !order.cancelledAt && order.fulfillmentStatus !== 'fulfilled'
  const checks = useQuery({ ...orpc.admin.orders.checks.queryOptions({ input: { id: order.id } }), enabled: waiting })
  const known = waiting ? checks.data : null

  if (order.cancelledAt) return <WhatsappCard order={order} />

  // Money already in hand, or on its way by transfer: there is nothing to confirm
  const awaitsTransfer = waitsForTransfer(order) && !order.returnedAt
  const confirmable =
    !order.paymentTransfer &&
    waiting &&
    order.fulfillmentStatus === 'unfulfilled' &&
    order.financialStatus === 'pending'
  const toConfirm = confirmable && !order.confirmedAt
  const sentAt = order.fulfillments[0]?.createdAt
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {order.returnedAt
            ? tr('This parcel came back')
            : order.deliveredAt
              ? tr('Delivered')
              : !waiting
                ? tr('On its way')
                : awaitsTransfer
                  ? order.paymentReference
                    ? tr('Check the payment')
                    : tr('Wait for the payment')
                  : toConfirm
                    ? tr('Check with the customer first')
                    : tr('Ready to send')}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <ol className="flex gap-2">
          {(confirmable || order.confirmedAt) && <Step label={tr('Confirmed')} at={order.confirmedAt} />}
          <Step label={tr('Sent')} done={!waiting} at={sentAt} />
          {order.returnedAt ? (
            <Step label={tr('Returned')} at={order.returnedAt} bad />
          ) : (
            <Step label={tr('Delivered')} at={order.deliveredAt} />
          )}
        </ol>
        {awaitsTransfer && <TransferCheck order={order} />}
        {known && <Warnings checks={known} />}
        {waiting ? (
          <BeforeSending order={order} toConfirm={toConfirm} checks={known ?? undefined} />
        ) : (
          <AfterSending order={order} />
        )}
      </CardContent>
    </Card>
  )
}

function Step({ label, at, done, bad }: { label: string; at?: Date | string | null; done?: boolean; bad?: boolean }) {
  const reached = done || Boolean(at)
  const Icon = bad ? XIcon : CheckIcon
  return (
    <li className="min-w-0 flex-1">
      <span
        className={cn('block h-1.5 rounded-full', reached ? (bad ? 'bg-loss' : 'bg-growth') : 'bg-muted-foreground/20')}
      />
      <span className={cn('mt-2 flex items-center gap-1', reached ? 'font-medium' : 'text-muted-foreground')}>
        {reached && <Icon className={cn('size-4 shrink-0', bad ? 'text-loss' : 'text-growth')} aria-hidden />}
        {label}
        <span className="sr-only">{reached ? ` ${tr('(done)')}` : ` ${tr('(not yet)')}`}</span>
      </span>
      {at && <span className="block text-xs text-muted-foreground">{formatDate(at)}</span>}
    </li>
  )
}

const parcels = (n: number) => (n === 1 ? tr('1 parcel') : tr('{n} parcels', { n }))

function Warnings({ checks }: { checks: Checks }) {
  if (!checks.refused && !checks.duplicates.length) return null
  return (
    <div className="space-y-2">
      {checks.refused > 0 && (
        <Notice icon={<TriangleAlertIcon className="text-loss" />} className="bg-loss/8">
          <p className="font-medium">
            {tr(
              checks.delivered > 0
                ? '{x} to this customer came back before, and {delivered} arrived'
                : '{x} to this customer came back before',
              { x: parcels(checks.refused), delivered: checks.delivered },
            )}
          </p>
          <p className="text-muted-foreground">
            {tr(
              checks.refused === 1
                ? 'They refused it or couldn’t be reached. Call before you send. Families can share one phone number, so it may be someone else.'
                : 'They refused them or couldn’t be reached. Call before you send. Families can share one phone number, so it may be someone else.',
            )}
          </p>
        </Notice>
      )}
      {checks.duplicates.length > 0 && (
        <Notice icon={<CopyIcon />} className="bg-marigold/15">
          <p className="font-medium">{tr('This may be the same order twice')}</p>
          <p className="text-muted-foreground">
            {tr('The same customer ordered the same product in')}{' '}
            {checks.duplicates.map((d, i) => (
              <span key={d.id}>
                {i > 0 && ', '}
                <Link
                  to="/admin/orders/$id"
                  params={{ id: d.id }}
                  className="-my-3 inline-block py-3 font-medium text-foreground underline underline-offset-4"
                >
                  {orderName(d.orderNumber)}
                </Link>
              </span>
            ))}
            {tr('. Ask if they want both.')}
          </p>
        </Notice>
      )}
    </div>
  )
}

function Notice({ icon, className, children }: { icon: ReactNode; className: string; children: ReactNode }) {
  return (
    <div className={cn('flex gap-3 rounded-lg p-3 [&>svg]:mt-0.5 [&>svg]:size-4 [&>svg]:shrink-0', className)}>
      {icon}
      <div className="min-w-0 space-y-0.5">{children}</div>
    </div>
  )
}

// Full width on phones, side by side where there is room
const actions = 'grid gap-2 sm:flex sm:flex-wrap sm:items-start'

function BeforeSending({ order, toConfirm, checks }: { order: Order; toConfirm: boolean; checks?: Checks }) {
  const run = useOrderAction()
  const confirm = useMutation(orpc.admin.orders.confirm.mutationOptions())
  const warning = [
    waitsForTransfer(order) && tr('The money isn’t marked as received yet.'),
    toConfirm && tr('You haven’t marked this order as confirmed.'),
    checks &&
      checks.refused > 0 &&
      tr('{parcels} to this customer came back before.', { parcels: parcels(checks.refused) }),
  ]
    .filter(Boolean)
    .join(' ')
  const send = (
    <SendButton order={order} primary={!toConfirm && !waitsForTransfer(order)} warning={warning || undefined} />
  )
  return (
    <div className={actions}>
      {!toConfirm && send}
      <WhatsappMessage order={order} primary={toConfirm} />
      {toConfirm ? (
        <Button
          variant="outline"
          className="min-h-11"
          disabled={confirm.isPending}
          onClick={() => run(confirm.mutateAsync({ id: order.id }), 'Order confirmed')}
        >
          <CheckIcon />
          {tr('Customer said yes')}
        </Button>
      ) : (
        order.confirmedAt &&
        order.fulfillmentStatus === 'unfulfilled' && (
          <Button
            variant="ghost"
            className="min-h-11"
            disabled={confirm.isPending}
            onClick={() => run(confirm.mutateAsync({ id: order.id, confirmed: false }), 'Order is no longer confirmed')}
          >
            <Undo2Icon />
            {tr('Undo confirmed')}
          </Button>
        )
      )}
      {toConfirm && send}
    </div>
  )
}

function AfterSending({ order }: { order: Order }) {
  const run = useOrderAction()
  const deliver = useMutation(orpc.admin.orders.markAsDelivered.mutationOptions())
  const pay = useMutation(orpc.admin.orders.markAsPaid.mutationOptions())
  if (order.returnedAt) {
    return (
      <>
        <p className="text-muted-foreground">
          {order.returnReason ? `${tr(reasonLabel[order.returnReason])}. ` : ''}
          {order.financialStatus === 'voided'
            ? tr('Nothing is owed on this order.')
            : tr('If the customer paid, use Refund to record the money you give back.')}
        </p>
        <div className={actions}>
          <WhatsappMessage order={order} />
        </div>
      </>
    )
  }
  return (
    <>
      {order.deliveredAt && isUnpaid(order) && (
        <p className="text-muted-foreground">
          {tr('The money isn’t recorded yet. When it reaches you, mark the order as paid.')}
        </p>
      )}
      <div className={actions}>
        {!order.deliveredAt && <DeliveredButton order={order} />}
        {order.deliveredAt && isUnpaid(order) && (
          <Button
            className="min-h-11"
            disabled={pay.isPending}
            onClick={() => run(pay.mutateAsync({ id: order.id }), 'Order marked as paid')}
          >
            {tr('Mark as paid')}
          </Button>
        )}
        <ReturnedButton order={order} />
        <WhatsappMessage order={order} />
        {order.deliveredAt && (
          <Button
            variant="ghost"
            className="min-h-11"
            disabled={deliver.isPending}
            onClick={() =>
              run(deliver.mutateAsync({ id: order.id, delivered: false }), 'Order is no longer marked as delivered')
            }
          >
            <Undo2Icon />
            {tr('Undo delivered')}
          </Button>
        )}
      </div>
    </>
  )
}

/** A cancelled order has no steps left, only the customer to tell */
function WhatsappCard({ order }: { order: Order }) {
  if (!order.phone && !order.shippingAddress?.phone) return null
  return (
    <Card>
      <CardHeader>
        <CardTitle>{tr('Tell the customer')}</CardTitle>
      </CardHeader>
      <CardContent className="text-sm">
        <div className={actions}>
          <WhatsappMessage order={order} primary />
        </div>
      </CardContent>
    </Card>
  )
}

function DeliveredButton({ order }: { order: Order }) {
  const run = useOrderAction()
  const [open, setOpen] = useState(false)
  const [paid, setPaid] = useState(false)
  const deliver = useMutation(orpc.admin.orders.markAsDelivered.mutationOptions())
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button className="min-h-11" />}>
        <CheckIcon />
        {tr('Delivered')}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{tr('Did {orderNumber} arrive?', { orderNumber: orderName(order.orderNumber) })}</DialogTitle>
          <DialogDescription>{tr('Mark it as delivered once the customer has the parcel.')}</DialogDescription>
        </DialogHeader>
        {isUnpaid(order) && (
          <label className="flex min-h-11 gap-3 rounded-lg border p-3 text-sm">
            <input
              type="checkbox"
              className="mt-0.5 size-4 shrink-0 accent-brand"
              checked={paid}
              onChange={(e) => setPaid(e.target.checked)}
            />
            <span>
              <span className="font-medium">{tr('I have the money too')}</span>
              <span className="block text-muted-foreground">
                {tr('Marks {totalCents} as paid. If your courier pays you later, leave this off for now.', {
                  totalCents: formatMoney(order.totalCents, order.currency),
                })}
              </span>
            </span>
          </label>
        )}
        <DialogFooter>
          <DialogClose render={<Button variant="ghost" className="min-h-11" />}>{tr('Not yet')}</DialogClose>
          <Button
            className="min-h-11"
            disabled={deliver.isPending}
            onClick={async () => {
              if (await run(deliver.mutateAsync({ id: order.id, paid }), 'Order marked as delivered')) setOpen(false)
            }}
          >
            {tr('Mark as delivered')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function ReturnedButton({ order }: { order: Order }) {
  const run = useOrderAction()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState<ReturnReason>('refused')
  const [restock, setRestock] = useState(true)
  const giveBack = useMutation(orpc.admin.orders.markAsReturned.mutationOptions())
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" className="min-h-11" />}>{tr('Came back')}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{tr('Did {orderNumber} come back?', { orderNumber: orderName(order.orderNumber) })}</DialogTitle>
          <DialogDescription>
            {tr('It stops counting as a sale. {x} This can’t be undone.', {
              x:
                isUnpaid(order) && order.financialStatus === 'pending'
                  ? tr('The customer owes nothing.')
                  : tr('Money already paid stays recorded until you refund it.'),
            })}
          </DialogDescription>
        </DialogHeader>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="return-reason">{tr('Why did it come back?')}</FieldLabel>
            <select
              id="return-reason"
              value={reason}
              onChange={(e) => {
                const next = e.target.value as ReturnReason
                setReason(next)
                // Damaged goods shouldn't be sold again; the seller can still tick it
                setRestock(next !== 'damaged')
              }}
              className="h-11 rounded-md border bg-background px-3 text-base sm:text-sm"
            >
              {RETURN_REASONS.map((r) => (
                <option key={r} value={r}>
                  {tr(reasonLabel[r])}
                </option>
              ))}
            </select>
            {(reason === 'refused' || reason === 'unreachable') && (
              <p className="text-sm text-muted-foreground">
                {tr('You’ll see a warning if this customer orders again.')}
              </p>
            )}
          </Field>
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <input
              type="checkbox"
              className="size-4 accent-brand"
              checked={restock}
              onChange={(e) => setRestock(e.target.checked)}
            />
            {tr('Put the items back in stock')}
          </label>
        </FieldGroup>
        <DialogFooter>
          <DialogClose render={<Button variant="ghost" className="min-h-11" />}>{tr('Close')}</DialogClose>
          <Button
            variant="destructive"
            className="min-h-11"
            disabled={giveBack.isPending}
            onClick={async () => {
              if (await run(giveBack.mutateAsync({ id: order.id, reason, restock }), 'Order marked as returned'))
                setOpen(false)
            }}
          >
            {tr('Mark as returned')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function SendButton({ order, primary, warning }: { order: Order; primary: boolean; warning?: string }) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const form = useZodForm(fulfillOrderInput, {
    defaultValues: { trackingCompany: '', trackingNumber: '', trackingUrl: '' },
  })
  const fulfill = useMutation(orpc.admin.orders.fulfill.mutationOptions())

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await fulfill.mutateAsync({ id: order.id, ...values })
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: orpc.admin.orders.key() }),
        queryClient.invalidateQueries({ queryKey: orpc.admin.analytics.key() }),
      ])
      toast.success(tr('Order marked as sent'))
      setOpen(false)
    } catch (error) {
      setServerError(form, error)
    }
  })

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button className="min-h-11" variant={primary ? 'default' : 'outline'} />}>
        {tr('Mark as sent')}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{tr('Mark {orderNumber} as sent', { orderNumber: orderName(order.orderNumber) })}</DialogTitle>
          <DialogDescription>
            {tr('For when you’ve handed the whole order to your rider or courier. Tracking is optional.')}
          </DialogDescription>
        </DialogHeader>
        {warning && <p className="rounded-lg bg-marigold/15 p-3 text-sm">{warning}</p>}
        <form onSubmit={onSubmit} noValidate>
          <FieldGroup>
            <TextField control={form.control} name="trackingNumber" label={tr('Tracking number')} autoComplete="off" />
            <TextField
              control={form.control}
              name="trackingCompany"
              label={tr('Shipping carrier')}
              placeholder={tr('TCS, Leopards…')}
              autoComplete="off"
            />
            <TextField
              control={form.control}
              name="trackingUrl"
              label={tr('Tracking URL')}
              type="url"
              autoComplete="off"
            />
            <FormError form={form} />
            <Field orientation="horizontal" className="justify-end">
              <Button type="submit" className="min-h-11" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? tr('Saving…') : tr('Mark as sent')}
              </Button>
            </Field>
          </FieldGroup>
        </form>
      </DialogContent>
    </Dialog>
  )
}
