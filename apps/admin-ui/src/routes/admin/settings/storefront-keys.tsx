import { createFileRoute } from '@tanstack/react-router'
import { tr } from '@/lib/tr'
import { PageHeader } from '@/components/admin/page-header'
import { StorefrontKeysCard } from '@/screens/settings/storefront-keys-card'

export const Route = createFileRoute('/admin/settings/storefront-keys')({ component: StorefrontKeysSettingsPage })
function StorefrontKeysSettingsPage() {
  return (
    <>
      <PageHeader title={tr('Storefront keys')} />
      <StorefrontKeysCard />
    </>
  )
}
