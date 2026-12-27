import { createFileRoute, Outlet, useLocation } from '@tanstack/react-router'
import { PageHeader } from '@/components/admin/page-header'
import { NotificationList } from '@/screens/settings/notifications/notification-list'
import { tr } from '@/lib/tr'

export const Route = createFileRoute('/admin/settings/notifications')({ component: NotificationsRoute })

function NotificationsRoute() {
  const pathname = useLocation({ select: (location) => location.pathname })
  return pathname === '/admin/settings/notifications' ? (
    <>
      <PageHeader title={tr('Notifications')} />
      <NotificationList />
    </>
  ) : (
    <Outlet />
  )
}
