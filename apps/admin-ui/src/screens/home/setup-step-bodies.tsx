// What is inside each step of the setup checklist (getting-started.tsx)
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { CopyIcon, ExternalLinkIcon } from 'lucide-react'
import { toast } from 'sonner'
import { z } from 'zod'
import { whatsappLink } from '@shopnex/storefront-sdk/whatsapp'
import { FormError, MoneyField, setServerError, useZodForm } from '@/components/admin/form'
import { WhatsappIcon } from '@/components/admin/whatsapp-icon'
import { Button } from '@/components/ui/button'
import { orpc, type Outputs } from '@/lib/orpc'
import { tr } from '@/lib/tr'

type Product = Outputs['admin']['products']['list']['items'][number]
type Shop = Outputs['admin']['shop']['get']

export function ProductStep({ products }: { products: Product[] }) {
  // One that is there already but isn't ready for customers: finish it rather than start another
  const visible = products.find((p) => p.status === 'active')
  const started = visible ?? products[0]
  if (!started)
    return (
      <>
        <p className="text-muted-foreground">
          {tr('A name and a price are enough to start. You add a photo on the next page.')}
        </p>
        <Button className="min-h-11" nativeButton={false} render={<Link to="/admin/products" search={{ new: 1 }} />}>
          {tr('Add a product')}
        </Button>
      </>
    )
  return (
    <>
      <p className="text-muted-foreground">
        {started.images.length === 0
          ? tr('{title} has no photo yet. Customers want to see what they buy.', { title: started.title })
          : tr('{title} is still a draft. Change it to Active so customers can see it.', { title: started.title })}
      </p>
      <Button
        className="min-h-11"
        nativeButton={false}
        render={<Link to="/admin/products/$id" params={{ id: started.id }} />}
      >
        {started.images.length === 0 ? tr('Add a photo') : tr('Open the product')}
      </Button>
    </>
  )
}

const CASH_ON_DELIVERY = {
  name: 'Cash on delivery',
  additionalDetails: 'Pay in cash when your parcel arrives.',
  instructions: 'Please keep the exact amount ready for the rider.',
  active: true,
}

export function PaymentStep({ onDone }: { onDone: () => void }) {
  const queryClient = useQueryClient()
  const create = useMutation(orpc.admin.paymentMethods.create.mutationOptions())
  async function turnOn() {
    try {
      await create.mutateAsync(CASH_ON_DELIVERY)
      await queryClient.invalidateQueries({ queryKey: orpc.admin.paymentMethods.key() })
      toast.success(tr('Cash on delivery is on'))
      onDone()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tr('Could not turn it on. Try again.'))
    }
  }
  return (
    <>
      <p className="text-muted-foreground">
        {tr(
          'Customers can’t order until there is a way to pay. You can take JazzCash, Easypaisa or bank transfers too.',
        )}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button className="min-h-11" disabled={create.isPending} onClick={() => void turnOn()}>
          {create.isPending ? tr('Turning on…') : tr('Turn on cash on delivery')}
        </Button>
        <Button
          variant="outline"
          className="min-h-11"
          nativeButton={false}
          render={<Link to="/admin/settings/payments" search={{ add: 'transfer' }} />}
        >
          {tr('Add JazzCash, Easypaisa or bank')}
        </Button>
      </div>
    </>
  )
}

const deliveryInput = z.object({
  priceCents: z
    .number({ error: () => tr('Type an amount, or 0 for free delivery.') })
    .int()
    .nonnegative(),
})

export function DeliveryStep({ currency, onDone }: { currency: string; onDone: () => void }) {
  const queryClient = useQueryClient()
  const create = useMutation(orpc.admin.shippingRates.create.mutationOptions())
  // Starts empty: a charge the seller didn't type must never reach a customer
  const form = useZodForm(deliveryInput, { defaultValues: { priceCents: null as unknown as number } })
  const onSubmit = form.handleSubmit(async ({ priceCents }) => {
    try {
      await create.mutateAsync({ name: 'Delivery', priceCents, freeAboveCents: null, active: true })
      await queryClient.invalidateQueries({ queryKey: orpc.admin.shippingRates.key() })
      toast.success(priceCents === 0 ? tr('Delivery is free') : tr('Delivery charge saved'))
      onDone()
    } catch (error) {
      setServerError(form, error)
    }
  })
  return (
    <form onSubmit={onSubmit} noValidate className="space-y-3 [&_input]:h-11">
      <MoneyField
        control={form.control}
        name="priceCents"
        label={tr('Delivery charge for each order')}
        currency={currency}
        description={tr('Type 0 for free delivery. You can change it in Settings, Shipping.')}
      />
      <FormError form={form} />
      <Button type="submit" className="min-h-11" disabled={form.formState.isSubmitting}>
        {form.formState.isSubmitting ? tr('Saving…') : tr('Save delivery charge')}
      </Button>
    </form>
  )
}

export function ShareStep({ shop, ready, onShared }: { shop: Shop; ready: boolean; onShared: () => void }) {
  const url = shop.storefrontUrl?.replace(/\/$/, '')
  if (!url) return <p className="text-muted-foreground">{tr('Your shop has no web address yet.')}</p>
  return (
    <>
      <p className="text-muted-foreground">
        {ready
          ? tr('Send it to friends and past customers, and put it in your Instagram and TikTok bio.')
          : tr('Look at your shop now, and share it once the first three steps are done.')}
      </p>
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="flex min-h-11 items-center gap-2 font-medium break-all underline underline-offset-4"
      >
        {url.replace(/^https?:\/\//, '')}
        <ExternalLinkIcon className="size-4 shrink-0" aria-label={tr('Opens in a new tab')} />
      </a>
      {ready && (
        <div className="flex flex-wrap gap-2">
          <Button
            className="min-h-11"
            nativeButton={false}
            onClick={onShared}
            render={
              <a
                href={whatsappLink(null, `${shop.name} is now online. Have a look and order here:\n${url}`)}
                target="_blank"
                rel="noopener noreferrer"
              />
            }
          >
            <WhatsappIcon />
            {tr('Share on WhatsApp')}
          </Button>
          <Button
            variant="outline"
            className="min-h-11"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(url)
                toast.success(tr('Link copied'))
                onShared()
              } catch {
                toast.error(tr('Could not copy. Press and hold the link above to copy it.'))
              }
            }}
          >
            <CopyIcon />
            {tr('Copy link')}
          </Button>
        </div>
      )}
    </>
  )
}
