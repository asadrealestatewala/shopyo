import { createFileRoute } from '@tanstack/react-router'
import { tr } from '@/lib/tr'
import { PageHeader } from '@/components/admin/page-header'
import { DomainsCard } from '@/screens/settings/domains-card'

export const Route = createFileRoute('/admin/settings/domains')({ component: DomainsSettingsPage })
function DomainsSettingsPage() {
  return (
    <>
      <PageHeader title={tr('Domains')} />
      <DomainsCard />
    </>
  )
}
