import { useState } from 'react'
import { toast } from 'sonner'
import { authClient } from '@shopnex/auth/client'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { tr } from '@/lib/tr'

// Until the owner confirms their address, the platform doesn't email their customers for them
export function ConfirmEmail({ email }: { email: string }) {
  const [pending, setPending] = useState(false)
  const again = async () => {
    setPending(true)
    const { error } = await authClient.sendVerificationEmail({ email, callbackURL: '/admin' })
    setPending(false)
    if (error) toast.error(tr("We couldn't send the email. Wait a minute, then try again."))
    else toast.success(tr('Sent to {email}', { email }))
  }
  return (
    <Card>
      <CardContent className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <span>
          <b>{tr('Confirm your email.')}</b>{' '}
          {tr('Open the link we sent to {email}, so your customers get their order emails.', { email })}
        </span>
        <Button size="sm" variant="outline" disabled={pending} onClick={() => void again()}>
          {pending ? tr('Sending…') : tr('Send it again')}
        </Button>
      </CardContent>
    </Card>
  )
}
