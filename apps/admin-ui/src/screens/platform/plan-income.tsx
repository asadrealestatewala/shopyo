// Owner dashboard → Income: the price, the switch that starts charging, the accounts sellers pay into, and the payments to check.
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { PlusIcon } from 'lucide-react'
import { useState } from 'react'
import { useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { planAccountInput } from '@shopnex/tenancy/contract'
import { FormError, TextField, setServerError, useZodForm } from '@/components/admin/form'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { clearAdminContext } from '@/lib/admin-context'
import { formatDate, formatDateTime } from '@/lib/format'
import { formatMoney } from '@/lib/money'
import { client, orpc, type Outputs } from '@/lib/orpc'

type Plan = Outputs['admin']['platform']['plan']
type Account = Plan['accounts'][number]
type Payment = Outputs['admin']['platform']['planPayments']['items'][number]

const KINDS = { jazzcash: 'JazzCash', easypaisa: 'Easypaisa', bank: 'Bank' } as const
const shopsText = (n: number) => `${n.toLocaleString('en')} ${n === 1 ? 'shop' : 'shops'}`

export function PlanIncome() {
  const { data: plan, error } = useQuery(orpc.admin.platform.plan.queryOptions())
  if (error) return <p className="text-sm text-destructive">{error.message}</p>
  if (!plan) return <Skeleton className="h-96 w-full" />
  return (
    <div className="space-y-6">
      <Numbers plan={plan} />
      {(plan.enabledAt || plan.waiting > 0) && <Payments waiting />}
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Charging plan={plan} />
        <Accounts plan={plan} />
      </div>
      <Payments />
    </div>
  )
}

/** Everything that depends on the plan, and this admin's own context */
function useRefresh() {
  const queryClient = useQueryClient()
  const router = useRouter()
  return async () => {
    await queryClient.invalidateQueries({ queryKey: orpc.admin.platform.key() })
    await queryClient.invalidateQueries({ queryKey: orpc.admin.plan.key() })
    clearAdminContext(router)
    await router.invalidate()
  }
}

function Numbers({ plan }: { plan: Plan }) {
  const money = (minor: number) => formatMoney(minor, plan.price.currency)
  const tiles = [
    { label: 'MRR', value: money(plan.mrrMinor), note: 'Income every month' },
    { label: 'ARR', value: money(plan.arrMinor), note: 'Income every year' },
    { label: 'Shops that pay', value: plan.payingShops.toLocaleString('en'), note: `Of ${shopsText(plan.shops)}` },
    { label: 'Received so far', value: money(plan.receivedMinor), note: 'Payments you confirmed' },
  ]
  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {tiles.map((t) => (
        <div key={t.label} className="rounded-xl bg-card p-4 shadow-card">
          <dt className="text-sm text-muted-foreground">{t.label}</dt>
          <dd className="mt-1 text-xl font-semibold tabular-nums sm:text-2xl">{t.value}</dd>
          <dd className="mt-1 text-sm text-muted-foreground">{t.note}</dd>
        </div>
      ))}
    </dl>
  )
}

function Charging({ plan }: { plan: Plan }) {
  const [asking, setAsking] = useState(false)
  const refresh = useRefresh()
  const price = formatMoney(plan.price.amountMinor, plan.price.currency)
  const on = Boolean(plan.enabledAt)
  const change = useMutation({
    mutationFn: () => client.admin.platform.setPlanOn({ on: !on }),
    onSuccess: async () => {
      toast.success(on ? 'Charging is off. Every unpaid shop is open again.' : 'Charging is on')
      setAsking(false)
      await refresh()
    },
    onError: (error) => toast.error(error.message),
  })
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          Charging sellers
          {on ? <Badge className="bg-growth/12 text-growth">On</Badge> : <Badge variant="secondary">Off</Badge>}
        </CardTitle>
        <CardDescription>
          {plan.freeDays} days free, then {price} a month for every shop.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <p>
          {on
            ? `On since ${formatDate(plan.enabledAt!, 'en')}. A shop that doesn’t pay goes offline for customers. Nothing in it is deleted.`
            : 'Sellers see no price and pay nothing until you switch this on.'}
        </p>
        {!on && plan.accounts.length === 0 && (
          <p className="text-muted-foreground">Add an account first, so sellers know where to pay.</p>
        )}
        <Button
          variant={on ? 'outline' : 'default'}
          className="h-11"
          disabled={!on && plan.accounts.length === 0}
          onClick={() => setAsking(true)}
        >
          {on ? 'Stop charging' : 'Start charging'}
        </Button>
      </CardContent>
      <Dialog open={asking} onOpenChange={setAsking}>
        <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="pe-8">{on ? 'Stop charging sellers?' : 'Start charging every shop?'}</DialogTitle>
            <DialogDescription>
              {on
                ? 'Sellers stop seeing a price, and shops that were offline for not paying open again. Payments you confirmed are kept.'
                : `This changes something for ${shopsText(plan.shops)}.`}
            </DialogDescription>
          </DialogHeader>
          {!on && (
            <ul className="list-disc space-y-2 ps-5 text-sm">
              <li>Every shop open today gets {plan.freeDays} free days, starting now.</li>
              <li>After that it costs {price} a month. A shop that doesn’t pay goes offline for customers.</li>
              <li>
                {plan.emailOn
                  ? 'Each shop’s owner gets an email about the price within a few minutes.'
                  : 'Shopyo’s email isn’t set up, so write to your sellers yourself.'}
              </li>
              <li>The Pricing and Terms pages on the website must already say this.</li>
              <li>Shops that shouldn’t pay, like your own: open them in Shops and choose “Never charge this shop”.</li>
            </ul>
          )}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" className="h-11 px-4" onClick={() => setAsking(false)}>
              Go back
            </Button>
            <Button className="h-11 px-4" disabled={change.isPending} onClick={() => change.mutate()}>
              {on ? 'Stop charging' : 'Start charging'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  )
}

function Accounts({ plan }: { plan: Plan }) {
  /** The one being changed, or 'new' */
  const [editing, setEditing] = useState<number | 'new' | null>(null)
  return (
    <Card>
      <CardHeader>
        <CardTitle>Where sellers pay you</CardTitle>
        <CardDescription>Your own accounts. Sellers see them on their plan page once charging is on.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {plan.accounts.length > 0 && (
          <ul className="divide-y text-sm">
            {plan.accounts.map((a, i) => (
              <li
                key={`${a.kind}${a.accountNumber}`}
                className="flex items-center justify-between gap-3 py-3 first:pt-0"
              >
                <div className="min-w-0 break-words">
                  <p className="font-medium">{a.kind === 'bank' ? a.bankName : KINDS[a.kind]}</p>
                  <p>{a.accountNumber}</p>
                  <p className="text-muted-foreground">{a.accountName}</p>
                </div>
                <Button variant="outline" className="h-11" onClick={() => setEditing(i)}>
                  Change
                </Button>
              </li>
            ))}
          </ul>
        )}
        {plan.accounts.length < 6 && (
          <Button variant="outline" className="h-11" onClick={() => setEditing('new')}>
            <PlusIcon />
            Add an account
          </Button>
        )}
      </CardContent>
      {editing !== null && <AccountDialog plan={plan} index={editing} onClose={() => setEditing(null)} />}
    </Card>
  )
}

const empty: Account = { kind: 'jazzcash', accountName: '', accountNumber: '', bankName: null }

function AccountDialog({ plan, index, onClose }: { plan: Plan; index: number | 'new'; onClose: () => void }) {
  const refresh = useRefresh()
  const form = useZodForm(planAccountInput, { defaultValues: index === 'new' ? empty : plan.accounts[index]! })
  const kind = useWatch({ control: form.control, name: 'kind' })
  async function save(accounts: Account[], message: string) {
    try {
      await client.admin.platform.savePlanAccounts({ accounts })
      toast.success(message)
      onClose()
      await refresh()
    } catch (error) {
      setServerError(form, error)
    }
  }
  const onSubmit = form.handleSubmit((values) => {
    const account = { ...values, bankName: values.kind === 'bank' ? values.bankName : null }
    return save(
      index === 'new' ? [...plan.accounts, account] : plan.accounts.map((a, i) => (i === index ? account : a)),
      'Account saved',
    )
  })
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{index === 'new' ? 'Add an account' : 'Change this account'}</DialogTitle>
          <DialogDescription>Check the number twice. Sellers send their money here.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} noValidate className="space-y-4 [&_input]:h-11">
          <div className="grid grid-cols-3 gap-2" role="group" aria-label="Kind of account">
            {(['jazzcash', 'easypaisa', 'bank'] as const).map((k) => (
              <Button
                key={k}
                type="button"
                variant={k === kind ? 'default' : 'outline'}
                className="h-11 px-2"
                aria-pressed={k === kind}
                onClick={() => form.setValue('kind', k, { shouldDirty: true })}
              >
                {KINDS[k]}
              </Button>
            ))}
          </div>
          {kind === 'bank' && (
            <TextField control={form.control} name="bankName" label="Bank’s name" nullable autoComplete="off" />
          )}
          <TextField
            control={form.control}
            name="accountNumber"
            label={kind === 'bank' ? 'Account number or IBAN' : 'Number or till ID'}
            autoComplete="off"
          />
          <TextField control={form.control} name="accountName" label="Name on the account" autoComplete="off" />
          <FormError form={form} />
          <div className="flex justify-between gap-2">
            {index === 'new' ? (
              <span />
            ) : (
              <Button
                type="button"
                variant="destructive"
                className="h-11"
                onClick={() =>
                  void save(
                    plan.accounts.filter((_, i) => i !== index),
                    'Account removed',
                  )
                }
              >
                Remove
              </Button>
            )}
            <Button type="submit" className="h-11" disabled={form.formState.isSubmitting}>
              Save
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

const PAGE = 20

function Payments({ waiting = false }: { waiting?: boolean }) {
  const [shown, setShown] = useState(PAGE)
  const { data, error } = useQuery({
    ...orpc.admin.platform.planPayments.queryOptions({
      input: { limit: Math.min(shown, 100), offset: 0, waiting: waiting || undefined },
    }),
    placeholderData: keepPreviousData,
    refetchInterval: waiting ? 60_000 : false,
  })
  // Nothing decided yet: the card above says it all
  if (!waiting && data?.total === 0) return null
  return (
    <Card>
      <CardHeader>
        <CardTitle>{waiting ? 'Payments to check' : 'Checked payments'}</CardTitle>
        {waiting && (
          <CardDescription>
            Look for each transaction ID in your own account first. A number or a screenshot alone doesn’t prove the
            money arrived.
          </CardDescription>
        )}
      </CardHeader>
      <CardContent>
        {error ? (
          <p className="text-sm text-destructive">{error.message}</p>
        ) : !data ? (
          <Skeleton className="h-16 w-full" />
        ) : data.items.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing is waiting.</p>
        ) : (
          <ul className="divide-y text-sm">
            {data.items.map((p) => (
              <PaymentRow key={p.id} payment={p} />
            ))}
          </ul>
        )}
        {data && data.total > shown && shown < 100 && (
          <Button variant="outline" className="mt-4 h-11" onClick={() => setShown(shown + PAGE)}>
            Show more
          </Button>
        )}
      </CardContent>
    </Card>
  )
}

function PaymentRow({ payment: p }: { payment: Payment }) {
  const refresh = useRefresh()
  const [rejecting, setRejecting] = useState(false)
  const decide = useMutation({
    mutationFn: (arrived: boolean) =>
      arrived
        ? client.admin.platform.confirmPlanPayment({ id: p.id })
        : client.admin.platform.rejectPlanPayment({ id: p.id }),
    onSuccess: async (done) => {
      toast.success(
        done.periodEnd
          ? `${p.shopName} is paid until ${formatDate(done.periodEnd, 'en')}`
          : `${p.shopName} is told the money wasn’t found`,
      )
      await refresh()
    },
    onError: (error) => toast.error(error.message),
  })
  return (
    <li className="grid gap-3 py-4 first:pt-0 last:pb-0 md:grid-cols-[1fr_auto] md:items-center">
      <div className="min-w-0 space-y-1">
        <p className="font-medium break-words">
          {p.shopName} · {formatMoney(p.amountMinor, p.currency)}
          {!p.shopId && <span className="font-normal text-muted-foreground"> (shop deleted)</span>}
        </p>
        <p>
          Transaction ID: <span className="font-semibold break-all select-all">{p.reference}</span>
        </p>
        <p className="text-muted-foreground">
          Sent {formatDateTime(p.createdAt, 'en')}
          {p.periodStart &&
            p.periodEnd &&
            `. Pays for ${formatDate(p.periodStart, 'en')} to ${formatDate(p.periodEnd, 'en')}`}
        </p>
        {p.usedBefore && p.status === 'waiting' && (
          <p className="font-medium text-loss">This transaction ID is on another payment too.</p>
        )}
      </div>
      {p.status === 'waiting' ? (
        rejecting ? (
          <div className="grid gap-2 sm:flex sm:items-center">
            <span>The shop may go offline. Sure?</span>
            <Button variant="outline" className="h-11" onClick={() => setRejecting(false)}>
              Go back
            </Button>
            <Button
              variant="destructive"
              className="h-11"
              disabled={decide.isPending}
              onClick={() => decide.mutate(false)}
            >
              Yes, not found
            </Button>
          </div>
        ) : (
          <div className="grid gap-2 sm:flex">
            <Button className="h-11" disabled={decide.isPending} onClick={() => decide.mutate(true)}>
              The money arrived
            </Button>
            <Button variant="outline" className="h-11" disabled={decide.isPending} onClick={() => setRejecting(true)}>
              I can’t find it
            </Button>
          </div>
        )
      ) : p.status === 'confirmed' ? (
        <Badge className="bg-growth/12 text-growth">Received</Badge>
      ) : (
        <Badge className="bg-loss/10 text-loss">Not found</Badge>
      )}
    </li>
  )
}
