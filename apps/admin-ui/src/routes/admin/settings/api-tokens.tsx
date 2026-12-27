import { createFileRoute } from '@tanstack/react-router'
import { tr } from '@/lib/tr'
import { PageHeader } from '@/components/admin/page-header'
import { ApiTokensCard } from '@/screens/settings/api-tokens-card'

export const Route = createFileRoute('/admin/settings/api-tokens')({ component: ApiTokensSettingsPage })
function ApiTokensSettingsPage() {
  return (
    <>
      <PageHeader title={tr('API tokens')} />
      <ApiTokensCard />
    </>
  )
}
