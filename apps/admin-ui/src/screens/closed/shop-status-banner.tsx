import { Link } from '@tanstack/react-router'

type Shop = { pausedAt: Date | null; closedAt: Date | null; statusNote: string | null }

/** Over every admin page while the shop is paused: what that means, and what Shopyo wrote about it */
export function ShopStatusBanner({ shop, superAdmin }: { shop: Shop; superAdmin: boolean }) {
  if (!shop.pausedAt && !shop.closedAt) return null
  return (
    <div role="status" className="border-b border-marigold bg-marigold/20 px-4 py-3 text-sm md:px-6">
      <p className="font-semibold">{shop.closedAt ? 'This shop is closed' : 'Your shop is paused'}</p>
      <p>
        {shop.closedAt
          ? 'Customers and the seller can’t open it. You can, because you run Shopyo.'
          : 'Customers can’t open it or place new orders. You can still look after the orders you have.'}
      </p>
      {shop.statusNote && (
        <p className="mt-2 break-words whitespace-pre-line">
          <span className="font-medium">Message from Shopyo:</span> {shop.statusNote}
        </p>
      )}
      {superAdmin ? (
        <Link to="/admin/platform" className="inline-flex min-h-11 items-center font-medium underline">
          Manage it on the Platform page
        </Link>
      ) : (
        <a href="/contact" className="inline-flex min-h-11 items-center font-medium underline">
          Contact Shopyo
        </a>
      )}
    </div>
  )
}
