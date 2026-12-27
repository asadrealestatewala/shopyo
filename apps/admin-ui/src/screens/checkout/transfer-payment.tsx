import { useRouter } from '@tanstack/react-router'
import { CheckIcon, CopyIcon } from 'lucide-react'
import { useState, useSyncExternalStore, type FormEvent } from 'react'
import { whatsappLink } from '@shopnex/storefront-sdk/whatsapp'
import { methodName } from './i18n'
import { WhatsappIcon } from '@/components/admin/whatsapp-icon'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { orderName } from '@/lib/format'
import { formatMoney } from '@/lib/money'
import type { CheckoutView } from './checkout-page'
import { sendReference } from './functions'
import { useSay } from './say-context'

type Order = Extract<CheckoutView, { kind: 'confirmation' }>['order']

// An unpaid order the customer pays by sending the money to the seller's own account: what to send and where, then the
// transaction ID, which staff look up in that account.
export function TransferPayment({
  token,
  shopName,
  order,
  transfer,
  whatsappNumber,
}: {
  token: string
  shopName: string
  order: Order
  transfer: NonNullable<Order['paymentTransfer']>
  whatsappNumber: string | null
}) {
  const { say, language } = useSay()
  const [editing, setEditing] = useState(false)
  const paid = order.transactions
    .filter((t) => t.status === 'success' && t.kind === 'sale')
    .reduce((sum, t) => sum + t.amountCents, 0)
  const due = formatMoney(order.totalCents - paid, order.currency, language)
  const reference = order.paymentReference
  return (
    <section className="space-y-4 rounded-lg border p-4">
      {reference && !editing ? (
        <div className="space-y-3" role="status">
          <h2 className="flex gap-2 text-lg font-medium">
            <CheckIcon className="mt-1 size-5 shrink-0 text-growth" aria-hidden />
            {say('transfer.received')}
          </h2>
          <p className="text-sm break-words">{say('transfer.yours', { reference })}</p>
          <div className="grid gap-2 sm:flex">
            {whatsappNumber && (
              <Button
                variant="outline"
                className="min-h-11"
                nativeButton={false}
                render={
                  <a
                    href={whatsappLink(
                      whatsappNumber,
                      say('transfer.whatsappMessage', {
                        shop: shopName,
                        name: orderName(order.orderNumber),
                        reference,
                      }),
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                  />
                }
              >
                <WhatsappIcon />
                {say('transfer.whatsapp')}
              </Button>
            )}
            <Button variant="ghost" className="min-h-11" onClick={() => setEditing(true)}>
              {say('transfer.change')}
            </Button>
          </div>
        </div>
      ) : (
        <>
          <h2 className="text-lg font-medium">
            {say('transfer.title', { amount: due, method: methodName(say, order.paymentMethodName ?? '') })}
          </h2>
          <p className="text-sm text-muted-foreground">{say('transfer.intro')}</p>
          <dl className="divide-y rounded-lg border">
            {transfer.bankName && <Row label={say('transfer.bank')} value={transfer.bankName} />}
            <Row label={say('transfer.number')} value={transfer.accountNumber} copy ltr />
            <Row label={say('transfer.name')} value={transfer.accountName} />
            <Row
              label={say('transfer.amount')}
              value={due}
              copy={plainAmount(order.totalCents - paid, order.currency)}
            />
          </dl>
          {transfer.qrUrl && (
            <figure className="space-y-2">
              <figcaption className="text-sm text-muted-foreground">{say('transfer.qr')}</figcaption>
              <img
                src={transfer.qrUrl}
                alt={say('transfer.qr')}
                className="w-56 max-w-full rounded-lg border bg-white object-contain p-3"
              />
            </figure>
          )}
          {transfer.note && (
            <p className="text-sm whitespace-pre-wrap">
              <bdi>{transfer.note}</bdi>
            </p>
          )}
          <ReferenceForm token={token} current={reference} onSent={() => setEditing(false)} />
        </>
      )}
    </section>
  )
}

/** Only digits (and a decimal point), ready to paste into a banking app's amount box */
const plainAmount = (minor: number, currency: string) => formatMoney(minor, currency, 'en').replace(/[^0-9.]/g, '')

function Row({ label, value, copy, ltr }: { label: string; value: string; copy?: boolean | string; ltr?: boolean }) {
  const { say } = useSay()
  const [copied, setCopied] = useState(false)
  async function onCopy() {
    try {
      await navigator.clipboard.writeText(typeof copy === 'string' ? copy : value)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // No permission to copy: the value is on the page to select
    }
  }
  return (
    <div className="flex min-h-14 items-center gap-2 px-3 py-2">
      <div className="min-w-0 flex-1">
        <dt className="text-xs text-muted-foreground">{label}</dt>
        {/* Digits in groups would swap places in a right-to-left line, and customers type what they see */}
        <dd className="font-medium break-words select-all">
          <bdi dir={ltr ? 'ltr' : 'auto'}>{value}</bdi>
        </dd>
      </div>
      {copy && (
        <Button
          type="button"
          variant="ghost"
          className="size-11 shrink-0 p-0"
          aria-label={copied ? say('transfer.copied') : say('transfer.copy', { what: label })}
          onClick={() => void onCopy()}
        >
          {copied ? <CheckIcon className="text-growth" /> : <CopyIcon />}
        </Button>
      )}
    </div>
  )
}

const noChanges = () => () => {}

function ReferenceForm({ token, current, onSent }: { token: string; current: string | null; onSent: () => void }) {
  const router = useRouter()
  const { say, language } = useSay()
  // Until the page's code has loaded (slow phones), the button would only reload the page and lose what was typed. The
  // input is read when sending, so an ID typed before that counts too.
  const ready = useSyncExternalStore(
    noChanges,
    () => true,
    () => false,
  )
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const reference = String(new FormData(e.currentTarget).get('reference') ?? '')
    setSending(true)
    setError(null)
    try {
      const result = await sendReference({ data: { token, reference, language } })
      if (result.error) setError(result.error)
      else {
        await router.invalidate()
        onSent()
      }
    } catch {
      setError(say('transfer.failed'))
    }
    setSending(false)
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-2">
      <label htmlFor="payment-reference" className="block text-sm font-medium">
        {say('transfer.label')}
      </label>
      <Input
        id="payment-reference"
        className="h-11 rtl:text-right"
        name="reference"
        dir="ltr"
        defaultValue={current ?? ''}
        maxLength={64}
        autoComplete="off"
        autoCapitalize="characters"
        aria-invalid={error ? true : undefined}
        aria-describedby="payment-reference-note"
        onChange={() => setError(null)}
      />
      <p
        id="payment-reference-note"
        role={error ? 'alert' : undefined}
        className={error ? 'text-sm text-destructive' : 'text-sm text-muted-foreground'}
      >
        {error ?? say('transfer.hint')}
      </p>
      <Button type="submit" size="lg" className="min-h-11 w-full" disabled={!ready || sending}>
        {sending ? say('transfer.sending') : say('transfer.send')}
      </Button>
    </form>
  )
}
