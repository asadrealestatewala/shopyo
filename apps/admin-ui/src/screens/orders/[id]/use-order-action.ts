import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { orpc } from '@/lib/orpc'

/** Runs a change to an order, says how it went and refreshes everything that shows orders. True when it worked. */
export function useOrderAction() {
  const queryClient = useQueryClient()
  return async (action: Promise<unknown>, success: string) => {
    try {
      await action
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: orpc.admin.orders.key() }),
        queryClient.invalidateQueries({ queryKey: orpc.admin.analytics.key() }),
      ])
      toast.success(success)
      return true
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not update order')
      return false
    }
  }
}
