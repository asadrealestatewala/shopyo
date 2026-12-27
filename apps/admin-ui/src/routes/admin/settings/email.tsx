import { createFileRoute } from '@tanstack/react-router'
import { tr } from '@/lib/tr'
import { PageHeader } from '@/components/admin/page-header'
import { EmailCard } from '@/screens/settings/email-card'

export const Route = createFileRoute('/admin/settings/email')({ component: EmailSettingsPage })
function EmailSettingsPage() {
  return (
    <>
      <PageHeader title={tr('Email')} />
      <EmailCard />
    </>
  )
}
