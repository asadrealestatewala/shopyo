import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { shopInput } from '@shopnex/tenancy/contract'
import { FormError, TextField, TextareaField, setServerError, useZodForm } from '@/components/admin/form'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldGroup } from '@/components/ui/field'
import { Skeleton } from '@/components/ui/skeleton'
import { orpc, type Outputs } from '@/lib/orpc'
import { tr } from '@/lib/tr'

type Shop = Outputs['admin']['shop']['get']

const detailsInput = shopInput.pick({ legalName: true, businessAddress: true, taxId: true })
const toDetails = (shop: Shop) => ({
  legalName: shop.legalName,
  businessAddress: shop.businessAddress,
  taxId: shop.taxId,
})

export function BusinessDetailsCard() {
  const shop = useQuery(orpc.admin.shop.get.queryOptions())
  return (
    <Card>
      <CardHeader>
        <CardTitle>{tr('Business details')}</CardTitle>
        <CardDescription>
          {tr(
            'Printed on your invoices. An invoice in the EU has to show who issues it: the business name, its address and its VAT number.',
          )}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {shop.data ? (
          <BusinessDetailsForm key={shop.data.id} shop={shop.data} />
        ) : shop.error ? (
          <p className="text-sm text-destructive">{shop.error.message}</p>
        ) : (
          <Skeleton className="h-40 w-full" />
        )}
      </CardContent>
    </Card>
  )
}

function BusinessDetailsForm({ shop }: { shop: Shop }) {
  const queryClient = useQueryClient()
  const form = useZodForm(detailsInput, { defaultValues: toDetails(shop) })
  const update = useMutation(orpc.admin.shop.update.mutationOptions())

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const saved = await update.mutateAsync(values)
      queryClient.setQueryData(orpc.admin.shop.get.queryKey(), saved)
      form.reset(toDetails(saved))
      toast.success(tr('Business details saved'))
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
          name="legalName"
          label={tr('Legal business name')}
          nullable
          placeholder={shop.name}
          description={tr('Leave empty to use the shop name.')}
          autoComplete="off"
        />
        <TextareaField
          control={form.control}
          name="businessAddress"
          label={tr('Business address')}
          nullable
          rows={4}
          placeholder={tr('Example Street 1\n10115 Berlin\nGermany')}
          description={tr('One line per row, as it should appear on the invoice.')}
        />
        <TextField
          control={form.control}
          name="taxId"
          label={tr('VAT or tax number')}
          nullable
          placeholder={tr('DE123456789')}
          description={tr('Leave empty if you are not registered for VAT.')}
          autoComplete="off"
        />
        <FormError form={form} />
        {isDirty && (
          <Field orientation="horizontal" className="justify-end">
            <Button type="button" variant="ghost" disabled={isSubmitting} onClick={() => form.reset()}>
              {tr('Discard')}
            </Button>
            <Button type="submit" variant="outline" disabled={isSubmitting}>
              {isSubmitting ? tr('Saving…') : tr('Save')}
            </Button>
          </Field>
        )}
      </FieldGroup>
    </form>
  )
}
