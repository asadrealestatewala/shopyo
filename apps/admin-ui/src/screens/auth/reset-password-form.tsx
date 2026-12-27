import { Link, useNavigate } from '@tanstack/react-router'
import { useEffect, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { authClient } from '@shopnex/auth/client'
import { MIN_PASSWORD } from '@shopnex/auth/contract'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { tr } from '@/lib/tr'

export function ResetPasswordForm({ token }: { token?: string }) {
  const navigate = useNavigate()
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(!token)
  const [ready, setReady] = useState(false)
  useEffect(() => setReady(true), [])

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!token) return
    const newPassword = String(new FormData(e.currentTarget).get('password'))
    setPending(true)
    const { error } = await authClient.resetPassword({ newPassword, token })
    setPending(false)
    if (error) {
      setFailed(true)
      return
    }
    toast.success(tr('Password changed. Log in with the new one.'))
    await navigate({ to: '/admin/login', replace: true })
  }

  if (failed) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{tr('This link no longer works')}</CardTitle>
          <CardDescription>{tr('Reset links work once, for one hour. Ask for a new one.')}</CardDescription>
        </CardHeader>
        <CardContent>
          <Button className="w-full" render={<Link to="/admin/forgot-password" />}>
            {tr('Send a new link')}
          </Button>
        </CardContent>
      </Card>
    )
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>{tr('Choose a new password')}</CardTitle>
        <CardDescription>{tr("You'll be logged out on your other devices.")}</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={(e) => void onSubmit(e)}>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="password">{tr('New password')}</FieldLabel>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete="new-password"
                minLength={MIN_PASSWORD}
                maxLength={128}
                required
                autoFocus
              />
              <FieldDescription>{tr('At least {MIN_PASSWORD} characters.', { MIN_PASSWORD })}</FieldDescription>
            </Field>
            <Button type="submit" disabled={pending || !ready}>
              {pending ? tr('Saving…') : tr('Save password')}
            </Button>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  )
}
