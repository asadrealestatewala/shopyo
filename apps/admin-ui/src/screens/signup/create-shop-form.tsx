import { z } from 'zod'
import { FormError, useZodForm } from '@/components/admin/form'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldGroup } from '@/components/ui/field'
import { PriceNote, type Price } from '@/screens/plan/price-note'
import { useCreateShop } from './use-create-shop'
import { tr } from '@/lib/tr'

// For a signed-in account that has no shop yet
export function CreateShopForm({ price }: { price: Price | null }) {
  const createShop = useCreateShop()
  const form = useZodForm(z.object({}), { defaultValues: {} })

  const onSubmit = form.handleSubmit(async () => {
    const error = await createShop()
    if (error) form.setError('root', { message: error })
  })

  return (
    <Card>
      <CardHeader>
        <CardTitle>{tr('Create your shop')}</CardTitle>
        <CardDescription>
          {tr("Your account isn't part of a shop yet. Next you'll name it and pick its currency.")}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} noValidate>
          <FieldGroup>
            <FormError form={form} />
            <PriceNote price={price} />
            <Field>
              <Button data-ph-capture="create-shop" type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? tr('Creating…') : tr('Create shop')}
              </Button>
            </Field>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  )
}
