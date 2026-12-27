import { createFileRoute } from '@tanstack/react-router'
import { tr } from '@/lib/tr'
import { PageHeader } from '@/components/admin/page-header'
import { ChannelsCard } from '@/screens/settings/channels-card'

export const Route = createFileRoute('/admin/settings/channels')({ component: ChannelsSettingsPage })
function ChannelsSettingsPage() {
  return (
    <>
      <PageHeader title={tr('Sales channels')} />
      <ChannelsCard />
    </>
  )
}
