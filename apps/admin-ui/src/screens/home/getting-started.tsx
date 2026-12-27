import { useQuery } from '@tanstack/react-query'
import { CheckIcon, ChevronDownIcon, XIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { cn } from 'cn'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { orpc } from '@/lib/orpc'
import { WhatsappForm } from '../settings/whatsapp-card'
import { readyToSell, setupFinished, setupSteps, type StepId } from './setup-steps'
import { DeliveryStep, PaymentStep, ProductStep, ShareStep } from './setup-step-bodies'
import { tr } from '@/lib/tr'

const DISMISSED_KEY = 'shopnex:getting-started-dismissed'
const SHARED_KEY = 'shopyo:shared-shop'

function readFlag(key: string, shopId: string) {
  try {
    return localStorage.getItem(`${key}:${shopId}`) === '1'
  } catch {
    return false
  }
}

function writeFlag(key: string, shopId: string, on: boolean) {
  try {
    if (on) localStorage.setItem(`${key}:${shopId}`, '1')
    else localStorage.removeItem(`${key}:${shopId}`)
  } catch {
    // Private window or blocked storage: it just comes back next visit
  }
}

const TITLES: Record<StepId, string> = {
  product: 'Add your first product',
  payment: 'Choose how customers pay',
  delivery: 'Set your delivery charge',
  whatsapp: 'Add your WhatsApp number',
  share: 'Share your shop',
}

/** The setup checklist on Home, for whoever manages the shop. Most steps are done right here, one open at a time. */
export function GettingStarted({ shopId, currency }: { shopId: string; currency: string }) {
  const [dismissed, setDismissed] = useState(() => readFlag(DISMISSED_KEY, shopId))
  const [shared, setShared] = useState(() => readFlag(SHARED_KEY, shopId))
  // The step the seller tapped; null: all closed; undefined: not touched, so the first one left is open
  const [picked, setPicked] = useState<StepId | null | undefined>(undefined)

  const enabled = !dismissed
  const shop = useQuery({ ...orpc.admin.shop.get.queryOptions(), enabled })
  const payments = useQuery({ ...orpc.admin.paymentMethods.list.queryOptions(), enabled })
  const shipping = useQuery({ ...orpc.admin.shippingRates.list.queryOptions(), enabled })
  const carriers = useQuery({ ...orpc.admin.carrierServices.list.queryOptions(), enabled })
  const products = useQuery({ ...orpc.admin.products.list.queryOptions({ input: { limit: 20 } }), enabled })
  const orders = useQuery({ ...orpc.admin.orders.list.queryOptions({ input: { limit: 1 } }), enabled })

  // Wait for all of them so the card doesn't flash with steps that are already done. Carrier services are
  // optional (an error just means none), so they don't hold the card back.
  if (dismissed || !shop.data || !payments.data || !shipping.data || !products.data || !orders.data) return null
  if (carriers.isPending) return null

  const steps = setupSteps({
    productsReady: products.data.items.filter((p) => p.status === 'active' && p.images.length > 0).length,
    paymentReady: payments.data.some((m) => m.active && m.ready),
    // An app that quotes delivery at checkout is delivery set up too
    deliveryReady: shipping.data.some((r) => r.active) || Boolean(carriers.data?.some((s) => s.active && s.ready)),
    whatsappNumber: shop.data.whatsappNumber,
    shared,
    orders: orders.data.total,
  })
  if (setupFinished(steps, orders.data.total)) return null

  const doneCount = steps.filter((s) => s.done).length
  const open = picked === undefined ? steps.find((s) => !s.done)?.id : picked
  // After a step is done here, the next one left opens by itself
  const next = () => setPicked(undefined)

  function dismiss() {
    setDismissed(true)
    writeFlag(DISMISSED_KEY, shopId, true)
    toast(tr('Setup steps hidden'), {
      action: {
        label: tr('Undo'),
        onClick: () => {
          setDismissed(false)
          writeFlag(DISMISSED_KEY, shopId, false)
        },
      },
    })
  }

  const markShared = () => {
    setShared(true)
    writeFlag(SHARED_KEY, shopId, true)
    next()
  }

  const bodies: Record<StepId, ReactNode> = {
    product: <ProductStep products={products.data.items} />,
    payment: <PaymentStep onDone={next} />,
    delivery: <DeliveryStep currency={currency} onDone={next} />,
    whatsapp: (
      <>
        <p className="text-muted-foreground">
          {tr('Your shop gets a WhatsApp button, so customers can ask you questions. Your number will be public.')}
        </p>
        <WhatsappForm shop={shop.data} />
      </>
    ),
    share: <ShareStep shop={shop.data} ready={readyToSell(steps)} onShared={markShared} />,
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{tr('Set up your shop')}</CardTitle>
        <CardDescription>
          {tr('{doneCount} of {count} done. {x}', {
            doneCount,
            count: steps.length,
            x: readyToSell(steps)
              ? tr('Your shop can take orders.')
              : tr('Finish the first three to be ready to sell.'),
          })}
        </CardDescription>
        <CardAction>
          <Button
            variant="ghost"
            size="icon"
            className="size-11"
            aria-label={tr('Hide the setup steps')}
            onClick={dismiss}
          >
            <XIcon />
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-4">
        <div
          role="progressbar"
          aria-label={tr('Setup steps done')}
          aria-valuemin={0}
          aria-valuemax={steps.length}
          aria-valuenow={doneCount}
          className="h-2 overflow-hidden rounded-full bg-muted"
        >
          <div
            className="h-full rounded-full bg-primary transition-[width] motion-reduce:transition-none"
            style={{ width: `${(doneCount / steps.length) * 100}%` }}
          />
        </div>
        <ol className="divide-y surface-inset">
          {steps.map((step, index) => {
            const isOpen = !step.done && open === step.id
            const label = (
              <>
                <span
                  aria-hidden
                  className={cn(
                    'flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold tabular-nums',
                    step.done && 'border-transparent bg-primary text-primary-foreground',
                  )}
                >
                  {step.done ? <CheckIcon className="size-3.5" /> : index + 1}
                </span>
                <span className={cn('min-w-0 flex-1 text-start', step.done ? 'text-muted-foreground' : 'font-medium')}>
                  {tr(TITLES[step.id])}
                  {step.done && <span className="sr-only"> {tr('(done)')}</span>}
                </span>
              </>
            )
            return (
              <li key={step.id}>
                {step.done ? (
                  <div className="flex min-h-12 items-center gap-3 px-3">{label}</div>
                ) : (
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={`setup-${step.id}`}
                    className="flex min-h-12 w-full items-center gap-3 rounded-lg px-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                    onClick={() => setPicked(isOpen ? null : step.id)}
                  >
                    {label}
                    <ChevronDownIcon
                      aria-hidden
                      className={cn(
                        'size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none',
                        isOpen && 'rotate-180',
                      )}
                    />
                  </button>
                )}
                {isOpen && (
                  <div id={`setup-${step.id}`} className="max-w-xl space-y-3 px-3 pb-4 text-sm sm:ps-12">
                    {bodies[step.id]}
                  </div>
                )}
              </li>
            )
          })}
        </ol>
      </CardContent>
    </Card>
  )
}
