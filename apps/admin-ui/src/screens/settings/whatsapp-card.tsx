// Settings → General → WhatsApp: the number behind the WhatsApp button on the shop's website. Empty = no button.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { displayWhatsappNumber, whatsappLink } from '@shopnex/storefront-sdk/whatsapp'
import { shopInput } from '@shopnex/tenancy/contract'
import { FormError, TextField, setServerError, useZodForm } from '@/components/admin/form'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldGroup } from '@/components/ui/field'
import { Skeleton } from '@/components/ui/skeleton'
import { orpc, type Outputs } from '@/lib/orpc'
import { tr } from '@/lib/tr'

type Shop = Outputs['admin']['shop']['get']

const whatsappInput = shopInput.pick({ whatsappNumber: true })
const toFields = (shop: Shop) => ({
  whatsappNumber: shop.whatsappNumber && displayWhatsappNumber(shop.whatsappNumber),
})

export function WhatsappCard() {
  const shop = useQuery(orpc.admin.shop.get.queryOptions())
  return (
    <Card id="whatsapp">
      <CardHeader>
        <CardTitle>{tr('WhatsApp')}</CardTitle>
        <CardDescription>
          {tr(
            'Add your number and your shop gets a WhatsApp button. Customers tap it to message you. Your number will be public. Leave it empty for no button.',
          )}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {shop.data ? (
          <WhatsappForm key={shop.data.id} shop={shop.data} />
        ) : shop.error ? (
          <p className="text-sm text-destructive">{shop.error.message}</p>
        ) : (
          <Skeleton className="h-16 w-full" />
        )}
      </CardContent>
    </Card>
  )
}

export function WhatsappForm({ shop }: { shop: Shop }) {
  const queryClient = useQueryClient()
  const form = useZodForm(whatsappInput, { defaultValues: toFields(shop) })
  const update = useMutation(orpc.admin.shop.update.mutationOptions())

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const saved = await update.mutateAsync(values)
      queryClient.setQueryData(orpc.admin.shop.get.queryKey(), saved)
      form.reset(toFields(saved))
      toast.success(saved.whatsappNumber ? tr('Your WhatsApp button is on') : tr('Your WhatsApp button is off'))
    } catch (error) {
      setServerError(form, error)
    }
  })

  const { isSubmitting, isDirty } = form.formState
  return (
    <form onSubmit={onSubmit} noValidate>
      <FieldGroup>
        <TextField
          control={form.control}
          name="whatsappNumber"
          label={tr('WhatsApp number')}
          description={tr('Outside Pakistan, start with + and the country code.')}
          type="tel"
          autoComplete="tel"
          placeholder="0300 1234567"
          className="h-11"
          nullable
        />
        <FormError form={form} />
        {isDirty ? (
          <Field orientation="horizontal" className="justify-end">
            <Button
              type="button"
              variant="ghost"
              className="min-h-11"
              disabled={isSubmitting}
              onClick={() => form.reset()}
            >
              {tr('Discard')}
            </Button>
            <Button type="submit" className="min-h-11" disabled={isSubmitting}>
              {isSubmitting ? tr('Saving…') : tr('Save number')}
            </Button>
          </Field>
        ) : (
          shop.whatsappNumber && (
            <Button
              variant="outline"
              className="min-h-11 sm:self-start"
              nativeButton={false}
              render={
                <a
                  href={whatsappLink(shop.whatsappNumber, `Hello ${shop.name}, I have a question.`)}
                  target="_blank"
                  rel="noopener noreferrer"
                />
              }
            >
              {tr('Test the button')}
            </Button>
          )
        )}
      </FieldGroup>
    </form>
  )
}
