import { Link, useLoaderData } from '@tanstack/react-router'
import { ShopnexBrand } from '@/components/admin/shopnex-logo'
import { SignOutButton } from '@/components/auth/sign-out-button'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { AcceptInvitation, InviteSignUpForm } from './invite-forms'
import { tr } from '@/lib/tr'

export function InvitePage() {
  const { invitation, session, existingUser, providers } = useLoaderData({ from: '/admin/invite/$id' })
  if (!invitation)
    return (
      <Shell
        title={tr('Invitation not valid')}
        description={tr(
          'It may have expired, been cancelled, or already been used. Ask the shop owner for a new link.',
        )}
      />
    )
  const { id, email, role, shopName } = invitation
  const title = tr('Join {shopName}', { shopName })
  const description = tr("You're invited as {role} ({email}).", {
    role: tr(roleLabel[role ?? 'member'] ?? role ?? ''),
    email,
  })
  const path = `/admin/invite/${id}`
  if (session) {
    const sameEmail = session.user.email.toLowerCase() === email.toLowerCase()
    return (
      <Shell title={title} description={description}>
        {sameEmail ? (
          <AcceptInvitation invitationId={id} />
        ) : (
          <div className="space-y-4 text-sm">
            <p className="text-muted-foreground">
              {tr("You're signed in as {email}. Sign out, then open this link again to accept as {email2}.", {
                email: session.user.email,
                email2: email,
              })}
            </p>
            <SignOutButton />
          </div>
        )}
      </Shell>
    )
  }
  if (existingUser)
    return (
      <Shell title={title} description={description}>
        <Button className="w-full" render={<Link to="/admin/login" search={{ next: path }} />}>
          {tr('Sign in as {email} to accept', { email })}
        </Button>
      </Shell>
    )
  return (
    <Shell title={title} description={tr('{description} Create your account to accept.', { description })}>
      <InviteSignUpForm invitationId={id} email={email} providers={providers} callbackURL={path} />
    </Shell>
  )
}

const roleLabel: Record<string, string> = { owner: 'an owner', admin: 'an admin', member: 'staff' }
function Shell({ title, description, children }: { title: string; description: string; children?: React.ReactNode }) {
  return (
    <div className="flex min-h-svh w-full flex-col items-center justify-center p-6 md:p-10">
      <ShopnexBrand />
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        {children && <CardContent>{children}</CardContent>}
      </Card>
    </div>
  )
}
