import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { clearAdminContext } from '@/lib/admin-context'
import { formatDate } from '@/lib/format'
import { client, orpc, type Outputs } from '@/lib/orpc'

type PlatformShop = Outputs['admin']['platform']['shops']['items'][number]
type Plan = NonNullable<PlatformShop['plan']>

const GIFT_DAYS = 7

export function planText({ state, endsAt }: Plan) {
  if (state === 'free' || !endsAt) return 'Free, never pays'
  const date = formatDate(endsAt, 'en')
  if (state === 'paid') return `Paid until ${date}`
  if (state === 'trial') return `Free days until ${date}`
  if (state === 'checking') return `Ended ${date}, a payment is waiting for you`
  return `Ended ${date}`
}

/** In a shop's dialog while Shopyo charges: let it off, or give it more time */
export function ShopPlanActions({ shop, plan, onDone }: { shop: PlatformShop; plan: Plan; onDone: () => void }) {
  const queryClient = useQueryClient()
  const router = useRouter()
  const free = plan.state === 'free'
  const run = useMutation({
    mutationFn: async (action: 'free' | 'days') => {
      if (action === 'days') {
        const { until } = await client.admin.platform.giveShopDays({ id: shop.id, days: GIFT_DAYS })
        return `${shop.name} has until ${formatDate(until, 'en')}`
      }
      await client.admin.platform.setShopFree({ id: shop.id, free: !free })
      return free ? `${shop.name} pays like other shops now` : `${shop.name} is free now`
    },
    onSuccess: async (message) => {
      toast.success(message)
      onDone()
      await queryClient.invalidateQueries({ queryKey: orpc.admin.platform.key() })
      // It may be the shop this admin is showing
      clearAdminContext(router)
      await router.invalidate()
    },
    onError: (error) => toast.error(error.message),
  })
  return (
    <div className="grid gap-2">
      {!free && (
        <Button variant="outline" className="h-11" disabled={run.isPending} onClick={() => run.mutate('days')}>
          Give {GIFT_DAYS} more free days
        </Button>
      )}
      <Button variant="outline" className="h-11" disabled={run.isPending} onClick={() => run.mutate('free')}>
        {free ? 'Charge this shop like others' : 'Never charge this shop'}
      </Button>
    </div>
  )
}
