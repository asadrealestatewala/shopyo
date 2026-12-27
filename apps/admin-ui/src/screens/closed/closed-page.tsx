import { useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ShopnexBrand } from '@/components/admin/shopnex-logo'
import { useSignOut } from '@/components/auth/sign-out-button'
import { Button } from '@/components/ui/button'
import { getSwitchableShops, switchShop } from '@/lib/session.functions'
import { tr } from '@/lib/tr'

type Shop = { id: string; name: string; statusNote: string | null }

/** All that the staff of a closed shop see: what happened, what Shopyo wrote, and their other shops */
export function ClosedPage({ shop }: { shop: Shop }) {
  const signOut = useSignOut()
  const { data: shops } = useQuery({
    queryKey: ['switchable-shops'],
    queryFn: () => getSwitchableShops({ data: undefined }),
  })
  const others = shops?.filter((s) => s.id !== shop.id) ?? []

  async function open(shopId: string) {
    const { ok } = await switchShop({ data: shopId })
    if (ok) window.location.assign('/admin')
    else toast.error(tr('Could not open that shop'))
  }

  return (
    <main className="flex min-h-svh w-full items-center justify-center p-6 md:p-10">
      <div className="w-full max-w-md">
        <ShopnexBrand />
        <h1 className="text-2xl font-semibold break-words">{tr('{name} is closed', { name: shop.name })}</h1>
        <p className="mt-2 text-muted-foreground">
          {tr(
            'Customers can’t open the shop, and its admin is locked. We keep its products and orders for at least 30 days after closing, so it can still be reopened in that time.',
          )}
        </p>
        {shop.statusNote && (
          <div className="mt-4 rounded-lg bg-muted p-4">
            <p className="text-sm font-medium">{tr('Message from Shopyo')}</p>
            <p className="mt-1 break-words whitespace-pre-line">{shop.statusNote}</p>
          </div>
        )}
        <p className="mt-4 text-muted-foreground">
          {tr('Is this a mistake, or do you need your orders? Write to us.')}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button className="h-11 px-5" render={<a href="/contact" />} nativeButton={false}>
            {tr('Contact Shopyo')}
          </Button>
          <Button variant="outline" className="h-11 px-5" onClick={signOut}>
            {tr('Sign out')}
          </Button>
        </div>
        {others.length > 0 && (
          <section className="mt-8">
            <h2 className="font-medium">{tr('Your other shops')}</h2>
            <div className="mt-2 grid gap-2">
              {others.map((s) => (
                <Button
                  key={s.id}
                  variant="outline"
                  className="h-11 justify-start truncate"
                  onClick={() => void open(s.id)}
                >
                  {tr('Open {name}', { name: s.name })}
                </Button>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  )
}
