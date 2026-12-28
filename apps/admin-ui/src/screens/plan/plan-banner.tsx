import { Link } from '@tanstack/react-router'
import type { ShopPlanView } from '@shopnex/tenancy'
import { formatDate } from '@/lib/format'
import { tr } from '@/lib/tr'
import { SOON_DAYS, daysLeft } from './plan-days'

/** Over every admin page when the shop's time with Shopyo is nearly over, or over */
export function PlanBanner({
  plan,
  canPay,
  onPlanPage,
}: {
  plan: ShopPlanView | null
  canPay: boolean
  /** The page itself says all this */
  onPlanPage: boolean
}) {
  if (!plan?.endsAt || onPlanPage || plan.state === 'checking') return null
  const ended = plan.state === 'ended'
  if (!ended && daysLeft(plan.endsAt) > SOON_DAYS) return null
  return (
    <div role="status" className="border-b border-marigold bg-marigold/20 px-4 py-3 text-sm md:px-6">
      <p className="font-semibold">
        {ended
          ? tr('Your shop is offline')
          : plan.state === 'trial'
            ? tr('Your free days end on {date}', { date: formatDate(plan.endsAt) })
            : tr('Your plan ends on {date}', { date: formatDate(plan.endsAt) })}
      </p>
      <p>
        {ended
          ? tr('Customers can’t open it until you pay for a month. Your products and orders are safe.')
          : tr('Pay for the next month to keep your shop open for customers.')}
      </p>
      {canPay ? (
        <Link to="/admin/settings/plan" className="inline-flex min-h-11 items-center font-medium underline">
          {tr('See how to pay')}
        </Link>
      ) : (
        <p>{tr('Ask the shop’s owner to pay.')}</p>
      )}
    </div>
  )
}

/** On Home, while there is still time: how many free days are left */
export function FreeDaysNote({ plan }: { plan: ShopPlanView | null }) {
  if (plan?.state !== 'trial' || !plan.endsAt || daysLeft(plan.endsAt) <= SOON_DAYS) return null
  return (
    <p className="mb-4 text-sm text-muted-foreground">
      {tr('{days} free days left.', { days: daysLeft(plan.endsAt) })}{' '}
      <Link
        to="/admin/settings/plan"
        className="-my-3 inline-block py-3 font-medium text-foreground underline underline-offset-4"
      >
        {tr('See your plan')}
      </Link>
    </p>
  )
}
