import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { shopInput } from '@shopnex/tenancy/contract'
import { FormError, setServerError, useZodForm } from '@/components/admin/form'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldGroup } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { countryNameIn, countryOptionsIn } from '@/lib/countries'
import { orpc, type Outputs } from '@/lib/orpc'
import { adminLanguage, tr } from '@/lib/tr'

type Shop = Outputs['admin']['shop']['get']

const countriesInput = shopInput.pick({ shipToCountries: true })
const toCountries = (shop: Shop) => ({ shipToCountries: shop.shipToCountries })

export function ShipToCountriesCard() {
  const shop = useQuery(orpc.admin.shop.get.queryOptions())
  return (
    <Card>
      <CardHeader>
        <CardTitle>{tr('Ship-to countries')}</CardTitle>
        <CardDescription>
          {tr(
            'The countries you sell to. With two or more, a theme can show a country picker (switch it on in the theme editor). Prices stay in {currency}.',
            { currency: shop.data?.currency ?? 'your shop currency' },
          )}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {shop.data ? (
          <ShipToCountriesForm key={shop.data.id} shop={shop.data} />
        ) : shop.error ? (
          <p className="text-sm text-destructive">{shop.error.message}</p>
        ) : (
          <Skeleton className="h-40 w-full" />
        )}
      </CardContent>
    </Card>
  )
}

function ShipToCountriesForm({ shop }: { shop: Shop }) {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const form = useZodForm(countriesInput, { defaultValues: toCountries(shop) })
  const update = useMutation(orpc.admin.shop.update.mutationOptions())
  const selected = form.watch('shipToCountries')

  const toggle = (code: string, on: boolean) =>
    form.setValue('shipToCountries', on ? [...selected, code] : selected.filter((c) => c !== code), {
      shouldDirty: true,
    })

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const saved = await update.mutateAsync(values)
      queryClient.setQueryData(orpc.admin.shop.get.queryKey(), saved)
      form.reset(toCountries(saved))
      toast.success(tr('Ship-to countries saved'))
    } catch (error) {
      setServerError(form, error)
    }
  })

  const query = search.trim().toLowerCase()
  const countries = countryOptionsIn(adminLanguage())
  const shown = query ? countries.filter((c) => c.label.toLowerCase().includes(query)) : countries
  const { isSubmitting, isDirty } = form.formState

  return (
    <form onSubmit={onSubmit} noValidate>
      <FieldGroup>
        <p className="text-sm text-muted-foreground">
          {selected.length === 0
            ? tr('None chosen: one market, visitors get no choice.')
            : selected.length === 1
              ? tr('{x} only: visitors get no choice.', { x: countryNameIn(adminLanguage(), selected[0]!) })
              : tr('{count} countries: visitors can choose where they ship to.', { count: selected.length })}
        </p>
        <Input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={tr('Search countries')}
          aria-label={tr('Search countries')}
        />
        <ul className="grid max-h-64 gap-1 overflow-y-auto rounded-md border p-2 text-sm sm:grid-cols-2">
          {shown.map((c) => (
            <li key={c.value}>
              <label className="flex items-center gap-2 rounded px-1 py-0.5 hover:bg-muted">
                <input
                  type="checkbox"
                  checked={selected.includes(c.value)}
                  onChange={(e) => toggle(c.value, e.target.checked)}
                />
                {c.label}
              </label>
            </li>
          ))}
          {shown.length === 0 && <li className="px-1 text-muted-foreground">{tr('No country matches.')}</li>}
        </ul>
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
