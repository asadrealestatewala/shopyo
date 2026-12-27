// Product page → Share: the product's address on the shop's website, to copy or send on WhatsApp.
import { useQuery } from '@tanstack/react-query'
import { CopyIcon } from 'lucide-react'
import { toast } from 'sonner'
import { whatsappLink } from '@shopnex/storefront-sdk/whatsapp'
import { WhatsappIcon } from '@/components/admin/whatsapp-icon'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { formatMoney } from '@/lib/money'
import { orpc } from '@/lib/orpc'
import type { Product } from './product-detail'
import { tr } from '@/lib/tr'

export function ShareCard({ product, currency }: { product: Product; currency: string }) {
  const shop = useQuery(orpc.admin.shop.get.queryOptions())
  const storefrontUrl = shop.data?.storefrontUrl
  if (!storefrontUrl) return null

  const url = `${storefrontUrl.replace(/\/$/, '')}/products/${encodeURIComponent(product.slug)}`
  const prices = product.variants.map((v) => v.priceCents)
  const lowest = prices.length ? Math.min(...prices) : null
  const price =
    lowest === null ? null : `${prices.some((p) => p !== lowest) ? 'From ' : ''}${formatMoney(lowest, currency)}`

  return (
    <Card>
      <CardHeader>
        <CardTitle>{tr('Share')}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {product.status === 'active' ? (
          <>
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="block text-sm break-all underline underline-offset-4"
            >
              {url}
            </a>
            <div className="flex flex-wrap gap-2">
              <Button
                className="min-h-11 flex-1"
                nativeButton={false}
                render={
                  <a
                    href={whatsappLink(null, [product.title, price, url].filter(Boolean).join('\n'))}
                    target="_blank"
                    rel="noopener noreferrer"
                  />
                }
              >
                <WhatsappIcon />
                {tr('Share on WhatsApp')}
              </Button>
              <Button
                variant="outline"
                className="min-h-11 flex-1"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(url)
                    toast.success(tr('Link copied'))
                  } catch {
                    toast.error(tr('Could not copy. Press and hold the link above to copy it.'))
                  }
                }}
              >
                <CopyIcon />
                {tr('Copy link')}
              </Button>
            </div>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            {tr('Customers can’t open this product yet. Set its status to Active and save, then share its link here.')}
          </p>
        )}
      </CardContent>
    </Card>
  )
}
