import { createFileRoute } from '@tanstack/react-router'
import { ClosedPage } from '@/screens/closed/closed-page'

// Where every admin page sends the staff of a shop that Shopyo closed (routes/admin/route.tsx)
export const Route = createFileRoute('/admin/closed')({
  staticData: { standalone: true },
  component: Closed,
})

function Closed() {
  const { access } = Route.useRouteContext()
  return access.tenant ? <ClosedPage shop={access.tenant.shop} /> : null
}
