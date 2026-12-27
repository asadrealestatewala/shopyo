import { Link, useNavigate, useRouter } from '@tanstack/react-router'
import { MIN_PASSWORD, setupInput } from '@shopnex/auth/contract'
import { authClient } from '@shopnex/auth/client'
import type { SocialProvider } from '@shopnex/auth/providers'
import { SocialButtons } from '@/components/auth/social-buttons'
import { FormError, TextField, useZodForm } from '@/components/admin/form'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldGroup } from '@/components/ui/field'
import { PriceNote, type Price } from '@/screens/plan/price-note'
import { clearAdminContext } from '@/lib/admin-context'
import { tr } from '@/lib/tr'
import { trError } from '@/lib/server-errors'

export function SignupForm({
  providers,
  importUrl,
  price,
}: {
  providers: SocialProvider[]
  importUrl?: string
  price: Price | null
}) {
  const navigate = useNavigate()
  const router = useRouter()
  // After signing up with Google or GitHub the provider sends them back here: the same place email sign-up goes
  const afterSignUp = importUrl ? `/admin/import?url=${encodeURIComponent(importUrl)}` : '/admin/welcome'
  const form = useZodForm(setupInput, { defaultValues: { email: '', password: '' } })

  const onSubmit = form.handleSubmit(async (values) => {
    // Signs the new account in too. Better Auth rate limits this per address; the shop comes next.
    const signUp = await authClient.signUp.email({
      ...values,
      name: values.email.split('@')[0]!.slice(0, 100),
      callbackURL: '/admin',
    })
    if (signUp.error) {
      form.setError('root', {
        message: (signUp.error.message && trError(signUp.error.message)) || tr('Sign-up failed'),
      })
      return
    }
    // Signing up made the shop too (createShopForNewAccount in @shopnex/auth)
    clearAdminContext(router)
    // Came to import a store: bring it across first; the shop gets named afterwards, already filled in from the store
    if (importUrl) await navigate({ to: '/admin/import', search: { url: importUrl }, replace: true })
    else await navigate({ to: '/admin/welcome', replace: true })
    await router.invalidate()
  })

  return (
    <Card>
      <CardHeader>
        <CardTitle>{tr('Start your store')}</CardTitle>
        <CardDescription>
          {tr("Create an account and your own shop. Next you'll name it and pick its currency.")}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} noValidate>
          <FieldGroup>
            <TextField
              control={form.control}
              name="email"
              label={tr('Email')}
              type="email"
              autoComplete="email"
              autoFocus
            />
            <TextField
              control={form.control}
              name="password"
              label={tr('Password')}
              type="password"
              autoComplete="new-password"
              description={tr('At least {MIN_PASSWORD} characters.', { MIN_PASSWORD })}
            />
            <FormError form={form} />
            <PriceNote price={price} />
            <Field>
              <Button data-ph-capture="signup" type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? tr('Creating your store…') : tr('Create store')}
              </Button>
            </Field>
            <SocialButtons providers={providers} intent="signup" callbackURL={afterSignUp} />
          </FieldGroup>
        </form>
      </CardContent>
      <CardFooter className="justify-center text-sm text-muted-foreground">
        {tr('Already have a store?')}&nbsp;
        <Link to="/admin/login" className="underline">
          {tr('Log in')}
        </Link>
      </CardFooter>
    </Card>
  )
}
