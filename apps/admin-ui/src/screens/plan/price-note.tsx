import { formatMoney } from '@/lib/money'
import { tr } from '@/lib/tr'

export type Price = { amountMinor: number; currency: string; freeDays: number }

/** What Shopyo costs, said before someone opens a shop. Nothing while it costs nothing */
export function PriceNote({ price }: { price: Price | null }) {
  if (!price) return null
  return (
    <p className="rounded-lg bg-accent p-3 text-sm">
      {tr('{days} days free, then {price} a month. You don’t need a card, and we take no cut of your sales.', {
        days: price.freeDays,
        price: formatMoney(price.amountMinor, price.currency),
      })}
    </p>
  )
}
