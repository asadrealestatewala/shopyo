// Order page, in the steps card: opens WhatsApp with a message about this order already written. The seller reads it, changes
// what they like and presses send there, so nothing goes out by itself.
import { useQuery } from '@tanstack/react-query'
import { ChevronDownIcon } from 'lucide-react'
import { type OrderMessage, orderMessages, orderMessageLink, orderWhatsappNumber } from '@shopnex/orders/messages'
import { WhatsappIcon } from '@/components/admin/whatsapp-icon'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { orpc, type Outputs } from '@/lib/orpc'
import { tr } from '@/lib/tr'

type Order = Outputs['admin']['orders']['get']

const labels: Record<OrderMessage, string> = {
  confirm: 'Confirm order on WhatsApp',
  payment: 'Ask about the payment on WhatsApp',
  address: 'Ask for the full address',
  shipped: 'Say it’s on its way',
  returned: 'Offer to send it again',
  cancelled: 'Say it’s cancelled',
  blank: 'Write your own',
}
// The big button names WhatsApp; in the menu under it that is already clear
const menuLabels = { ...labels, confirm: 'Confirm the order', payment: 'Ask about the payment' }
const buttonLabels: Record<OrderMessage, string> = {
  ...labels,
  shipped: 'Send “on its way” on WhatsApp',
  returned: 'Offer to send it again on WhatsApp',
  cancelled: 'Send “cancelled” on WhatsApp',
  blank: 'Message on WhatsApp',
}

export function WhatsappMessage({ order, primary = false }: { order: Order; primary?: boolean }) {
  const shop = useQuery(orpc.admin.shop.get.queryOptions())
  if (!shop.data) return null
  if (!orderWhatsappNumber(order)) {
    return order.phone || order.shippingAddress?.phone ? (
      <p className="py-2 text-muted-foreground">
        {tr('This phone number can’t be opened in WhatsApp. Check it’s complete.')}
      </p>
    ) : null
  }
  const shopName = shop.data.name
  const [next, ...others] = orderMessages(order) as [OrderMessage, ...OrderMessage[]]
  const link = (kind: OrderMessage) => (
    <a href={orderMessageLink(kind, order, shopName)!} target="_blank" rel="noopener noreferrer" />
  )
  return (
    <div className="flex">
      <Button
        className={cn('min-h-11 flex-1', others.length > 0 && 'rounded-e-none')}
        variant={primary ? 'default' : 'outline'}
        nativeButton={false}
        render={link(next)}
      >
        <WhatsappIcon />
        {tr(buttonLabels[next])}
      </Button>
      {others.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant={primary ? 'default' : 'outline'}
                className={cn('min-h-11 w-11 rounded-s-none', primary ? 'border-s-white/40' : 'border-s-0')}
                aria-label={tr('Other WhatsApp messages')}
              />
            }
          >
            <ChevronDownIcon />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-auto min-w-52">
            {others.map((kind) => (
              <DropdownMenuItem key={kind} className="min-h-11 px-3" render={link(kind)}>
                {tr(menuLabels[kind])}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  )
}
