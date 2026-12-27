import { createFileRoute } from '@tanstack/react-router'
import { tr } from '@/lib/tr'
import { PageHeader } from '@/components/admin/page-header'
import { LanguagesCard } from '@/screens/settings/languages-card'

export const Route = createFileRoute('/admin/settings/languages')({ component: LanguagesSettingsPage })
function LanguagesSettingsPage() {
  return (
    <>
      <PageHeader title={tr('Languages')} />
      <LanguagesCard />
    </>
  )
}
