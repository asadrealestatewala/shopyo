import { createFileRoute } from '@tanstack/react-router'
import { PageHeader } from '@/components/admin/page-header'
import { tr } from '@/lib/tr'
import { PlanPage } from '@/screens/plan/plan-page'

export const Route = createFileRoute('/admin/settings/plan')({ component: PlanSettingsPage })
function PlanSettingsPage() {
  return (
    <>
      <PageHeader title={tr('Your plan')} />
      <PlanPage />
    </>
  )
}
