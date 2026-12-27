import { createFileRoute } from '@tanstack/react-router'
import { tr } from '@/lib/tr'
import { PageHeader } from '@/components/admin/page-header'
import { CustomFieldsCard } from '@/screens/settings/custom-fields-card'

export const Route = createFileRoute('/admin/settings/custom-fields')({ component: CustomFieldsSettingsPage })
function CustomFieldsSettingsPage() {
  return (
    <>
      <PageHeader title={tr('Custom fields')} />
      <CustomFieldsCard />
    </>
  )
}
