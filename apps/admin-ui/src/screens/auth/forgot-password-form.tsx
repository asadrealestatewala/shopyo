import { Link } from '@tanstack/react-router'
import { useEffect, useState, type FormEvent } from 'react'
import { authClient } from '@shopnex/auth/client'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { tr } from '@/lib/tr'

export function ForgotPasswordForm() {
  const [pending, setPending] = useState(false)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [ready, setReady] = useState(false)
  useEffect(() => setReady(true), [])

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const email = String(new FormData(e.currentTarget).get('email'))
    setPending(true)
    setError(null)
    const result = await authClient.requestPasswordReset({ email, redirectTo: '/admin/reset-password' })
    setPending(false)
    if (result.error) {
      setError(
        result.error.status === 429
          ? tr('Too many tries. Wait a minute, then try again.')
          : tr("We couldn't send the email. Try again in a few minutes."),
      )
    } else setSentTo(email)
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{sentTo ? tr('Check your email') : tr('Forgot your password?')}</CardTitle>
        <CardDescription>
          {sentTo
            ? tr('If {sentTo} has a Shopyo account, a link to choose a new password is on its way. Look in spam too.', {
                sentTo,
              })
            : tr("Enter your email and we'll send you a link to choose a new one.")}
        </CardDescription>
      </CardHeader>
      {!sentTo && (
        <CardContent>
          <form onSubmit={(e) => void onSubmit(e)}>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="email">{tr('Email')}</FieldLabel>
                <Input id="email" name="email" type="email" autoComplete="email" required autoFocus />
              </Field>
              {error && (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}
              <Button type="submit" disabled={pending || !ready}>
                {pending ? tr('Sending…') : tr('Send the link')}
              </Button>
            </FieldGroup>
          </form>
        </CardContent>
      )}
      <CardFooter className="justify-center text-sm">
        <Link to="/admin/login" className="underline">
          {tr('Back to log in')}
        </Link>
      </CardFooter>
    </Card>
  )
}
