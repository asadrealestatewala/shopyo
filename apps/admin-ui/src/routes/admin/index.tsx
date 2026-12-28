import { createFileRoute } from '@tanstack/react-router'
import { HomeDashboard } from '@/screens/home/home-dashboard'
import { ConfirmEmail } from '@/screens/home/confirm-email'
import { FreeDaysNote } from '@/screens/plan/plan-banner'
import { Page } from '@/components/admin/page'

export const Route = createFileRoute('/admin/')({ component: HomePage })

function HomePage() {
  const { access } = Route.useRouteContext()
  return (
    <Page>
      {access.accountEmails && access.session && !access.session.user.emailVerified && (
        <ConfirmEmail email={access.session.user.email} />
      )}
      <FreeDaysNote plan={access.plan} />
      <HomeDashboard currency={access.tenant?.shop.currency ?? 'USD'} shopId={access.tenant?.shop.id ?? 'default'} />
    </Page>
  )
}
