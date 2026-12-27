// Settings → Your plan: what the shop pays Shopyo, until when, and how. The seller sends the money to Shopyo's own account and types
// the transaction ID; Shopyo's owner checks it (Owner dashboard → Income).
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { CheckIcon, CopyIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { planPaymentInput } from '@shopnex/tenancy/contract'
import { FormError, TextField, setServerError, useZodForm } from '@/components/admin/form'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { clearAdminContext } from '@/lib/admin-context'
import { formatDate } from '@/lib/format'
import { formatMoney } from '@/lib/money'
import { orpc, type Outputs } from '@/lib/orpc'
import { tr } from '@/lib/tr'
import { daysLeft } from './plan-days'

type Plan = NonNullable<Outputs['admin']['plan']['get']>
type Payment = Plan['payments'][number]

export function PlanPage() {
  const { data: plan, error, isPending } = useQuery(orpc.admin.plan.get.queryOptions())
  if (error) return <p className="text-sm text-destructive">{error.message}</p>
  if (isPending) return <Skeleton className="h-64 w-full" />
  if (!plan)
    return (
      <Card>
        <CardHeader>
          <CardTitle>{tr('Shopyo costs nothing today')}</CardTitle>
          <CardDescription>{tr('There is nothing to pay.')}</CardDescription>
        </CardHeader>
      </Card>
    )
  const waiting = plan.payments.find((p) => p.status === 'waiting')
  return (
    <div className="space-y-6">
      <Summary plan={plan} />
      {plan.state !== 'free' && (waiting ? <Waiting payment={waiting} plan={plan} /> : <Pay plan={plan} />)}
      {plan.payments.length > 0 && <Payments payments={plan.payments} />}
    </div>
  )
}

function Summary({ plan }: { plan: Plan }) {
  const date = plan.endsAt && formatDate(plan.endsAt)
  const left = plan.endsAt ? daysLeft(plan.endsAt) : 0
  const price = formatMoney(plan.price.amountMinor, plan.price.currency)
  const [title, text] =
    plan.state === 'free'
      ? [tr('Your shop is free'), tr('Shopyo doesn’t charge this shop.')]
      : plan.state === 'ended'
        ? [
            tr('Your shop is offline'),
            tr(
              'Your time ended on {date}. Customers can’t open your shop until you pay. Your products and orders are safe.',
              {
                date,
              },
            ),
          ]
        : plan.state === 'checking'
          ? [
              tr('Your shop is open'),
              tr('Your time ended on {date}. It stays open while we check your payment.', { date }),
            ]
          : plan.state === 'trial'
            ? [
                left === 1 ? tr('Your last free day') : tr('{days} free days left', { days: left }),
                tr('Free until {date}. After that it costs {price} a month.', { date, price }),
              ]
            : [tr('Paid until {date}', { date }), tr('{price} a month. Pay early and the days are added.', { price })]
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">{title}</CardTitle>
        <CardDescription>{text}</CardDescription>
      </CardHeader>
      <CardContent className="text-sm text-muted-foreground">
        {tr('Shopyo never takes money by itself, and takes no cut of your sales. You decide each month.')}
      </CardContent>
    </Card>
  )
}

const KINDS = { jazzcash: 'JazzCash', easypaisa: 'Easypaisa', bank: 'Bank transfer' } as const

function Pay({ plan }: { plan: Plan }) {
  const queryClient = useQueryClient()
  const router = useRouter()
  const form = useZodForm(planPaymentInput, { defaultValues: { reference: '' } })
  const pay = useMutation(orpc.admin.plan.pay.mutationOptions())
  const refused = plan.payments[0]?.status === 'rejected' ? plan.payments[0] : null
  const price = formatMoney(plan.price.amountMinor, plan.price.currency)
  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await pay.mutateAsync(values)
      toast.success(tr('Sent. We’ll check it.'))
      await queryClient.invalidateQueries({ queryKey: orpc.admin.plan.key() })
      clearAdminContext(router)
      await router.invalidate()
    } catch (error) {
      setServerError(form, error)
    }
  })
  return (
    <Card>
      <CardHeader>
        <CardTitle>{tr('Pay for a month')}</CardTitle>
        <CardDescription>
          {tr('Send {price} to one of these accounts, then type the transaction ID from your app.', { price })}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {refused && (
          <p role="status" className="rounded-lg bg-loss/8 p-3 text-sm">
            <span className="font-medium text-loss">{tr('We couldn’t find your last payment.')}</span>{' '}
            {tr('Transaction ID:')} <bdi className="break-words">{refused.reference}</bdi>.{' '}
            {tr('Check the number and send it again, or')}{' '}
            <a href="/contact" className="-my-3 inline-block py-3 font-medium underline underline-offset-4">
              {tr('write to us')}
            </a>
            .
          </p>
        )}
        <ul className="grid gap-3 lg:grid-cols-2">
          {plan.accounts.map((a) => (
            <li key={`${a.kind}${a.accountNumber}`} className="rounded-lg border p-4 text-sm">
              <p className="font-semibold">{a.kind === 'bank' ? <bdi>{a.bankName}</bdi> : KINDS[a.kind]}</p>
              <div className="mt-1 flex items-center justify-between gap-3">
                <span dir="ltr" className="min-w-0 text-base font-medium break-all">
                  {a.accountNumber}
                </span>
                <CopyButton value={a.accountNumber} />
              </div>
              <p className="break-words text-muted-foreground">
                {tr('Name on the account')}: <bdi>{a.accountName}</bdi>
              </p>
            </li>
          ))}
        </ul>
        <form onSubmit={onSubmit} noValidate className="space-y-3 [&_input]:h-11">
          <TextField
            control={form.control}
            name="reference"
            label={tr('Transaction ID')}
            description={tr('It’s in the message or receipt you get after sending.')}
            autoComplete="off"
          />
          <FormError form={form} />
          <Button type="submit" className="min-h-11 w-full sm:w-auto" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? tr('Sending…') : tr('I sent the money')}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}

function CopyButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false)
  async function copy() {
    try {
      await navigator.clipboard.writeText(value.replace(/\s/g, ''))
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error(tr('Couldn’t copy. Hold the number to select it.'))
    }
  }
  return (
    <Button variant="outline" className="min-h-11 shrink-0" onClick={() => void copy()}>
      {copied ? <CheckIcon className="text-growth" /> : <CopyIcon />}
      {copied ? tr('Copied') : tr('Copy')}
    </Button>
  )
}

function Waiting({ payment, plan }: { payment: Payment; plan: Plan }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{tr('We’re checking your payment')}</CardTitle>
        <CardDescription>
          {tr('A person looks for it in our account, so it can take a day or two.')}{' '}
          {plan.state !== 'ended' && tr('Your shop stays open while you wait.')}
        </CardDescription>
      </CardHeader>
      <CardContent className="text-sm">
        {tr('Transaction ID:')} <bdi className="font-medium break-words">{payment.reference}</bdi>
      </CardContent>
    </Card>
  )
}

function Payments({ payments }: { payments: Payment[] }) {
  const status = {
    waiting: <Badge className="bg-marigold/30 text-foreground">{tr('Checking')}</Badge>,
    confirmed: <Badge className="bg-growth/12 text-growth">{tr('Received')}</Badge>,
    rejected: <Badge className="bg-loss/10 text-loss">{tr('Not found')}</Badge>,
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>{tr('Your payments to Shopyo')}</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="divide-y text-sm">
          {payments.map((p) => (
            <li key={p.id} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
              <div className="min-w-0">
                <p className="font-medium">
                  <bdi>{formatMoney(p.amountMinor, p.currency)}</bdi> · {formatDate(p.createdAt)}
                </p>
                <p className="break-words text-muted-foreground">
                  <bdi>{p.reference}</bdi>
                </p>
                {p.periodStart && p.periodEnd && (
                  <p className="text-muted-foreground">
                    {tr('For {start} to {end}', { start: formatDate(p.periodStart), end: formatDate(p.periodEnd) })}
                  </p>
                )}
              </div>
              {status[p.status]}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}
