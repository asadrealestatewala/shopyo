// Settings → General → Social media: which networks' icons the shop's footer shows, in every theme, and where they lead.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useController, type Control } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { SOCIAL_NAMES, SOCIAL_NETWORKS, type SocialNetwork } from '@shopnex/storefront-sdk/social'
import { socialLinksInput } from '@shopnex/tenancy/contract'
import { FormError, TextField, setServerError, useZodForm } from '@/components/admin/form'
import { SocialIcon } from '@/components/admin/social-icon'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldGroup } from '@/components/ui/field'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { orpc, type Outputs } from '@/lib/orpc'
import { tr } from '@/lib/tr'

type Shop = Outputs['admin']['shop']['get']

// Every network, always: saving decides for each of them, over whatever a theme has of its own
const socialInput = z.object({ socialLinks: socialLinksInput.required() })
type SocialValues = z.input<typeof socialInput>

const toFields = (shop: Shop): SocialValues => ({
  socialLinks: Object.fromEntries(
    SOCIAL_NETWORKS.map((network) => [network, shop.socialLinks[network] ?? { url: '', on: false }]),
  ) as SocialValues['socialLinks'],
})

export function SocialCard() {
  const shop = useQuery(orpc.admin.shop.get.queryOptions())
  return (
    <Card id="social">
      <CardHeader>
        <CardTitle>{tr('Social media')}</CardTitle>
        <CardDescription>
          {tr('Switch on the ones you use. Their icons show at the bottom of your shop, whichever theme you choose.')}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {shop.data ? (
          <SocialForm key={shop.data.id} shop={shop.data} />
        ) : shop.error ? (
          <p className="text-sm text-destructive">{shop.error.message}</p>
        ) : (
          <Skeleton className="h-64 w-full" />
        )}
      </CardContent>
    </Card>
  )
}

function SocialForm({ shop }: { shop: Shop }) {
  const queryClient = useQueryClient()
  const form = useZodForm(socialInput, { defaultValues: toFields(shop) })
  const update = useMutation(orpc.admin.shop.update.mutationOptions())

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const saved = await update.mutateAsync(values)
      queryClient.setQueryData(orpc.admin.shop.get.queryKey(), saved)
      form.reset(toFields(saved))
      toast.success(tr('Your social media icons are saved'))
    } catch (error) {
      setServerError(form, error)
    }
  })

  const { isSubmitting, isDirty } = form.formState
  return (
    <form onSubmit={onSubmit} noValidate>
      <FieldGroup>
        <ul className="divide-y">
          {SOCIAL_NETWORKS.map((network) => (
            <NetworkRow key={network} control={form.control} network={network} />
          ))}
        </ul>
        <FormError form={form} />
        {isDirty && (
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
              {isSubmitting ? tr('Saving…') : tr('Save links')}
            </Button>
          </Field>
        )}
      </FieldGroup>
    </form>
  )
}

function NetworkRow({
  control,
  network,
}: {
  control: Control<SocialValues, unknown, SocialValues>
  network: SocialNetwork
}) {
  const { field } = useController({ control, name: `socialLinks.${network}.on` })
  const name = SOCIAL_NAMES[network]
  return (
    <li className="py-1.5">
      <div className="flex min-h-11 items-center gap-3">
        <SocialIcon network={network} className="size-5 shrink-0" />
        <span className="flex-1 text-sm font-medium">
          <bdi>{name}</bdi>
        </span>
        <Switch
          ref={field.ref}
          checked={field.value}
          onCheckedChange={field.onChange}
          onBlur={field.onBlur}
          aria-label={tr('Show {network}', { network: name })}
        />
      </div>
      {field.value && (
        <div className="pt-1 pb-3">
          <TextField
            control={control}
            name={`socialLinks.${network}.url`}
            label={tr('{network} link or username', { network: name })}
            placeholder="@sana.fashion"
            inputMode="url"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            dir="ltr"
            className="h-11"
          />
        </div>
      )}
    </li>
  )
}
