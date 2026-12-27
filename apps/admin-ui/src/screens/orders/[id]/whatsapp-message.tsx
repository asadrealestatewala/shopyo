// Order page → Customer: opens WhatsApp with a message about this order already written. The seller reads it, changes
// what they like and presses send there, so nothing goes out by itself.
import { useQuery } from '@tanstack/react-query'
import { ChevronDownIcon } from 'lucide-react'
import {
  nextOrderMessage,
  ORDER_MESSAGES,
  type OrderMessage,
  orderMessageLink,
  orderWhatsappNumber,
} from '@shopnex/orders/messages'
import { WhatsappIcon } from '@/components/admin/whatsapp-icon'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { orpc, type Outputs } from '@/lib/orpc'

type Order = Outputs['admin']['orders']['get']

const labels: Record<OrderMessage, string> = {
  confirm: 'Confirm order on WhatsApp',
  address: 'Ask for the full address',
  shipped: 'Say it’s on its way',
  cancelled: 'Say it’s cancelled',
  blank: 'Write your own',
}
// The big button names WhatsApp; in the menu under it that is already clear
const menuLabels = { ...labels, confirm: 'Confirm the order' }
const buttonLabels: Record<OrderMessage, string> = {
  ...labels,
  shipped: 'Send “on its way” on WhatsApp',
  cancelled: 'Send “cancelled” on WhatsApp',
}

export function WhatsappMessage({ order }: { order: Order }) {
  const shop = useQuery(orpc.admin.shop.get.queryOptions())
  if (!shop.data) return null
  if (!orderWhatsappNumber(order)) {
    return order.phone || order.shippingAddress?.phone ? (
      <p className="pt-2 text-muted-foreground">This phone number can’t be opened in WhatsApp. Check it’s complete.</p>
    ) : null
  }
  const shopName = shop.data.name
  const next = nextOrderMessage(order)
  // A cancelled order is only cancelled; an open one is never announced as cancelled
  const others = ORDER_MESSAGES.filter(
    (kind) => kind !== next && (order.cancelledAt ? kind === 'blank' : kind !== 'cancelled'),
  )
  const link = (kind: OrderMessage) => (
    <a href={orderMessageLink(kind, order, shopName)!} target="_blank" rel="noopener noreferrer" />
  )
  return (
    <div className="space-y-2 pt-3">
      <Button className="min-h-11 w-full" nativeButton={false} render={link(next)}>
        <WhatsappIcon />
        {buttonLabels[next]}
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="outline" className="min-h-11 w-full" />}>
          Other messages
          <ChevronDownIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          {others.map((kind) => (
            <DropdownMenuItem key={kind} className="min-h-11 px-3" render={link(kind)}>
              {menuLabels[kind]}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <p className="text-xs text-muted-foreground">Opens WhatsApp with the message written. You press send.</p>
    </div>
  )
}
