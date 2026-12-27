import { createFileRoute } from '@tanstack/react-router'
import { tr } from '@/lib/tr'
import { PageHeader } from '@/components/admin/page-header'
import { WebhooksCard } from '@/screens/settings/webhooks-card'

export const Route = createFileRoute('/admin/settings/webhooks')({ component: WebhooksSettingsPage })
function WebhooksSettingsPage() {
  return (
    <>
      <PageHeader title={tr('Webhooks')} />
      <WebhooksCard />
    </>
  )
}
