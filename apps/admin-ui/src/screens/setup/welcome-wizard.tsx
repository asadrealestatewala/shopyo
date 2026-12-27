import { useMutation, useQuery } from '@tanstack/react-query'
import { useNavigate, useRouter } from '@tanstack/react-router'
import { useEffect } from 'react'
import { z } from 'zod'
import { shopInput } from '@shopnex/tenancy/contract'
import { CheckboxField, FormError, SelectField, TextField, setServerError, useZodForm } from '@/components/admin/form'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldGroup } from '@/components/ui/field'
import { Skeleton } from '@/components/ui/skeleton'
import { clearAdminContext } from '@/lib/admin-context'
import { currencyOptionsIn } from '@/lib/currency'
import { orpc } from '@/lib/orpc'
import { samplePaymentMethod, sampleShippingRate } from '../settings/samples'
import { adminLanguage, tr } from '@/lib/tr'

const input = shopInput
  .pick({ name: true, currency: true })
  .required()
  .extend({ samples: z.boolean(), slug: z.string() })

// The address a new shop starts with (isStarterSlug in @shopnex/tenancy): the owner may pick a real one here, once
const STARTER_SLUG = /^shop-[0-9a-f]{8}([0-9a-f]{8})?$/
// What the shop is called until it is named (NEW_SHOP_NAME there)
const UNNAMED = 'My Shop'
// The name typed on the front page (deploy/shopyo/site/site.js), kept in this browser until the shop has it
const TYPED_NAME = 'shopyo:name'

const toSlug = (name: string) =>
  name
    .normalize('NFKD')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 40)
    .replace(/^-+|-+$/g, '')

function typedName() {
  try {
    return localStorage.getItem(TYPED_NAME)?.trim().slice(0, 40) ?? ''
  } catch {
    return ''
  }
}

// Shown right after the owner account is created: the two things that are awkward to change later (prices are
// stored in the shop's currency). Payments, shipping and the first product are on the Home checklist; the checkbox
// below fills them in with clearly labelled samples (and a few sample products), off by default so a real shop never takes orders on them.
export function WelcomeWizard() {
  const { data: shop, error } = useQuery(orpc.admin.shop.get.queryOptions())
  return (
    <Card>
      <CardHeader>
        <CardTitle>{tr('Name your shop')}</CardTitle>
        <CardDescription>{tr('Shown to customers on your storefront and at checkout.')}</CardDescription>
      </CardHeader>
      <CardContent>
        {shop ? (
          <ShopStep name={shop.name} currency={shop.currency} slug={shop.slug} root={shop.storefrontUrlManaged} />
        ) : error ? (
          <p className="text-sm text-destructive">{error.message}</p>
        ) : (
          <Skeleton className="h-40 w-full" />
        )}
      </CardContent>
    </Card>
  )
}

function AddressHint({ form }: { form: { watch: (name: 'slug') => string } }) {
  const host = typeof window === 'undefined' ? '' : window.location.host
  const slug = toSlug(form.watch('slug'))
  return (
    <>
      {tr('The link you share:')}{' '}
      <span className="font-medium break-all text-foreground">
        {slug || 'your-shop'}.{host}
      </span>
      {tr('. You can choose it once.')}
    </>
  )
}

function ShopStep({ name, currency, slug, root }: { name: string; currency: string; slug: string; root: boolean }) {
  const unnamed = name === UNNAMED
  const picksAddress = root && STARTER_SLUG.test(slug)
  const navigate = useNavigate()
  const router = useRouter()
  const form = useZodForm(input, { defaultValues: { name, currency, slug: '', samples: false } })
  // Only the browser knows these, so they are filled in after the page has loaded
  useEffect(() => {
    if (!unnamed) return
    const typed = typedName()
    if (typed) {
      form.setValue('name', typed)
      form.setValue('slug', toSlug(typed))
    }
    if (Intl.DateTimeFormat().resolvedOptions().timeZone === 'Asia/Karachi') form.setValue('currency', 'PKR')
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, before anything is typed
  }, [])
  const update = useMutation(orpc.admin.shop.update.mutationOptions())
  const chooseAddress = useMutation(orpc.admin.shop.chooseAddress.mutationOptions())
  const addPaymentMethod = useMutation(orpc.admin.paymentMethods.create.mutationOptions())
  const addShippingRate = useMutation(orpc.admin.shippingRates.create.mutationOptions())
  const addProducts = useMutation(orpc.admin.products.addSamples.mutationOptions())
  const onSubmit = form.handleSubmit(async ({ samples, slug: address, ...values }) => {
    if (picksAddress && !chooseAddress.isSuccess) {
      try {
        await chooseAddress.mutateAsync({ slug: toSlug(address || values.name) })
      } catch (error) {
        setServerError(form, error, { BAD_REQUEST: 'slug', CONFLICT: 'slug' })
        return
      }
    }
    try {
      await update.mutateAsync(values)
      if (samples) {
        await addPaymentMethod.mutateAsync(samplePaymentMethod)
        await addShippingRate.mutateAsync(sampleShippingRate)
        await addProducts.mutateAsync({})
      }
      // The sidebar and header show the shop name (server-rendered)
      try {
        localStorage.removeItem(TYPED_NAME)
      } catch {
        // Private browsing: nothing was kept
      }
      clearAdminContext(router)
      await navigate({ to: '/admin', replace: true })
      await router.invalidate()
    } catch (error) {
      setServerError(form, error)
    }
  })
  return (
    <form onSubmit={onSubmit} noValidate>
      <FieldGroup>
        <TextField
          control={form.control}
          name="name"
          label={tr('Shop name')}
          autoComplete="off"
          autoFocus
          onValueChange={(value) => {
            // The address follows the name until it is typed in itself
            if (picksAddress && !form.formState.dirtyFields.slug) form.setValue('slug', toSlug(value))
          }}
        />
        {picksAddress && (
          <TextField
            control={form.control}
            name="slug"
            label={tr('Shop address')}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={40}
            description={<AddressHint form={form} />}
          />
        )}
        <SelectField
          control={form.control}
          name="currency"
          label={tr('Currency')}
          description={tr('Prices are stored in this currency.')}
          options={currencyOptionsIn(adminLanguage())}
        />
        <CheckboxField
          control={form.control}
          name="samples"
          label={tr('Add sample products, a payment method and a shipping rate')}
          description={tr('So you can place a test order right away. Change or delete them any time.')}
        />
        <FormError form={form} />
        <Field orientation="horizontal" className="justify-end">
          <Button type="submit" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? tr('Saving…') : tr('Continue')}
          </Button>
        </Field>
      </FieldGroup>
    </form>
  )
}
