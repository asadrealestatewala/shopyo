import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ArrowLeftIcon, PrinterIcon } from 'lucide-react'
import { Fragment, useState } from 'react'
import { AddressLines } from '@/components/admin/address'
import { Button } from '@/components/ui/button'
import { languageDirection } from '@shopnex/storefront-sdk/i18n'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDate, orderName } from '@/lib/format'
import { formatMoney } from '@/lib/money'
import { isMissing } from '@/lib/not-found'
import { orpc, type Outputs } from '@/lib/orpc'
import { type AdminLanguage, asAdminLanguage, tr, translate } from '@/lib/tr'
import { trParts } from '@/components/admin/tr-parts'

type Order = Outputs['admin']['orders']['get']
type Shop = Outputs['admin']['shop']['get']

type Address = NonNullable<Order['shippingAddress']>
const sameAddress = (a: Address, b: Address) =>
  [a.firstName, a.lastName, a.company, a.address1, a.address2, a.city, a.province, a.countryCode, a.zip]
    .map((part) => part ?? '')
    .join('|') ===
  [b.firstName, b.lastName, b.company, b.address1, b.address2, b.city, b.province, b.countryCode, b.zip]
    .map((part) => part ?? '')
    .join('|')

// The invoice number is the order number: it is unique and counts up without gaps unless orders are deleted
export const invoiceNumber = (orderNumber: number) => `INV-${orderNumber}`

/**
 * Printable invoice for one order: who issues it, who it is for, what was bought, the tax by rate and the total.
 * Shown without the admin around it, so printing (or "Save as PDF") gives the page and nothing else. The paper is in the language
 * the customer shopped in, with a button to switch; what is around it is in the seller's.
 */
export function InvoicePage({ id }: { id: string }) {
  const order = useQuery(orpc.admin.orders.get.queryOptions({ input: { id } }))
  const shop = useQuery(orpc.admin.shop.get.queryOptions())

  if (order.error) {
    return (
      <Frame>
        <p className="p-8 text-sm">{isMissing(order.error) ? tr('Order not found.') : order.error.message}</p>
      </Frame>
    )
  }
  if (!order.data || !shop.data) {
    return (
      <Frame>
        <Skeleton className="m-8 h-96 w-auto bg-neutral-200" />
      </Frame>
    )
  }
  return <Invoice order={order.data} shop={shop.data} />
}

function Frame({
  children,
  toolbar,
  language,
}: {
  children: React.ReactNode
  toolbar?: React.ReactNode
  language?: AdminLanguage
}) {
  return (
    <div className="min-h-svh bg-neutral-100 p-4 text-neutral-900 print:bg-white print:p-0 md:p-8">
      <div className="mx-auto max-w-3xl">
        {toolbar}
        <div
          data-invoice
          lang={language}
          dir={language && languageDirection(language)}
          className="bg-white shadow-sm print:shadow-none"
        >
          {children}
        </div>
      </div>
    </div>
  )
}

function Invoice({ order: o, shop }: { order: Order; shop: Shop }) {
  const [language, setLanguage] = useState(asAdminLanguage(o.languageCode?.split('-')[0]))
  const other = language === 'ur' ? 'en' : 'ur'
  const t = (text: string, vars?: Record<string, unknown>) => translate(language, text, vars)
  const money = (cents: number) => formatMoney(cents, o.currency, 'en')
  const billTo = o.billingAddress ?? o.shippingAddress
  // Only when it is somewhere else: an order's billing address is often a copy of the shipping one
  const shipTo =
    o.billingAddress && o.shippingAddress && !sameAddress(o.billingAddress, o.shippingAddress)
      ? o.shippingAddress
      : null
  const shipping = o.shippingLines[0]
  const refunded = o.transactions
    .filter((t) => t.kind === 'refund' && t.status === 'success')
    .reduce((sum, t) => sum + t.amountCents, 0)
  // Tax is part of the total when prices include it and on top of it otherwise: either way the total minus tax is net
  const netCents = o.totalCents - o.taxCents
  const missing =
    !shop.businessAddress && !shop.taxId
      ? tr('This invoice has no business address and no VAT or tax number.')
      : !shop.businessAddress
        ? tr('This invoice has no business address.')
        : !shop.taxId
          ? tr('This invoice has no VAT or tax number.')
          : null
  const paid =
    o.financialStatus === 'paid' || o.financialStatus === 'partially_refunded' || o.financialStatus === 'refunded'

  return (
    <Frame
      language={language}
      toolbar={
        <div className="mb-4 space-y-3 print:hidden">
          <div className="flex items-center justify-between gap-3">
            <Button
              variant="ghost"
              size="sm"
              render={<Link to="/admin/orders/$id" params={{ id: o.id }} />}
              className="text-neutral-900 max-md:h-11"
            >
              <ArrowLeftIcon />
              {orderName(o.orderNumber)}
            </Button>
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                className="text-neutral-900 max-md:h-11"
                onClick={() => setLanguage(other)}
              >
                {other === 'ur' ? tr('Invoice in Urdu') : tr('Invoice in English')}
              </Button>
              <Button size="sm" className="max-md:h-11" onClick={() => window.print()}>
                <PrinterIcon />
                {tr('Print or save as PDF')}
              </Button>
            </div>
          </div>
          {missing && (
            <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
              {missing}{' '}
              {trParts(tr('If your business has them, add them in {settings}.'), {
                settings: (
                  <Link to="/admin/settings/general" className="font-medium underline">
                    {tr('Settings')}
                  </Link>
                ),
              })}
            </p>
          )}
        </div>
      }
    >
      <article className="space-y-8 p-8 text-sm print:p-0">
        {o.cancelledAt && (
          <p className="border border-neutral-900 p-2 text-center font-semibold uppercase tracking-wide">
            {t('This order was cancelled')}
          </p>
        )}

        <header className="flex flex-wrap items-start justify-between gap-6">
          <div className="space-y-1">
            <p className="text-base font-semibold">{shop.legalName || shop.name}</p>
            {shop.businessAddress && <p className="whitespace-pre-line leading-relaxed">{shop.businessAddress}</p>}
            {shop.taxId && (
              <p>
                {t('VAT / Tax ID')}: <bdi>{shop.taxId}</bdi>
              </p>
            )}
          </div>
          <div className="space-y-1 sm:text-end">
            <h1 className="text-2xl font-semibold">{t('Invoice')}</h1>
            <dl className="grid grid-cols-[auto_auto] gap-x-4 gap-y-0.5 sm:justify-end">
              <dt className="text-neutral-500">{t('Invoice number')}</dt>
              <dd className="font-medium">{invoiceNumber(o.orderNumber)}</dd>
              <dt className="text-neutral-500">{t('Invoice date')}</dt>
              <dd>{formatDate(o.createdAt, language)}</dd>
              <dt className="text-neutral-500">{t('Order')}</dt>
              <dd>{orderName(o.orderNumber)}</dd>
            </dl>
          </div>
        </header>

        <section className="grid gap-6 sm:grid-cols-2">
          <div className="space-y-1">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-neutral-500">{t('Bill to')}</h2>
            {billTo && <AddressLines address={billTo} language={language} />}
            <p>
              <bdi>{o.email}</bdi>
            </p>
          </div>
          {shipTo && (
            <div className="space-y-1">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-neutral-500">{t('Ship to')}</h2>
              <AddressLines address={shipTo} language={language} />
            </div>
          )}
        </section>

        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b border-neutral-900 text-xs uppercase tracking-wide text-neutral-500">
              <th className="py-2 pe-4 text-start font-semibold">{t('Description')}</th>
              <th className="px-2 py-2 text-end font-semibold">{t('Qty')}</th>
              <th className="px-2 py-2 text-end font-semibold">{t('Unit price')}</th>
              <th className="py-2 ps-2 text-end font-semibold">{t('Amount')}</th>
            </tr>
          </thead>
          <tbody>
            {o.items.map((item) => (
              <tr key={item.id} className="border-b border-neutral-200 align-top">
                <td className="py-2 pe-4">
                  <div>{item.title}</div>
                  {(item.variantTitle || item.sku) && (
                    <div className="text-xs text-neutral-500">
                      {[item.variantTitle, item.sku && `SKU ${item.sku}`].filter(Boolean).join(' · ')}
                    </div>
                  )}
                </td>
                <td className="px-2 py-2 text-end tabular-nums">{item.quantity}</td>
                <td className="px-2 py-2 text-end tabular-nums">{money(item.unitPriceCents)}</td>
                <td className="py-2 ps-2 text-end tabular-nums">{money(item.unitPriceCents * item.quantity)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <dl className="ms-auto grid max-w-xs grid-cols-[1fr_auto] gap-x-6 gap-y-1 tabular-nums">
          <dt>{t('Subtotal')}</dt>
          <dd className="text-end">{money(o.subtotalCents)}</dd>
          <dt>{shipping ? `${t('Shipping')} · ${shipping.title}` : t('Shipping')}</dt>
          <dd className="text-end">{money(o.shippingCents)}</dd>
          {o.discountCents > 0 && (
            <>
              <dt>{t('Discount')}</dt>
              <dd className="text-end">
                <bdi>−{money(o.discountCents)}</bdi>
              </dd>
            </>
          )}
          {o.taxCents > 0 && (
            <>
              <dt className="mt-1 border-t border-neutral-300 pt-1">{t('Total excluding tax')}</dt>
              <dd className="mt-1 border-t border-neutral-300 pt-1 text-end">{money(netCents)}</dd>
              {o.taxLines.map((t, i) => (
                <Fragment key={i}>
                  <dt>
                    {t.title} {t.ratePercent}%
                  </dt>
                  <dd className="text-end">{money(t.amountCents)}</dd>
                </Fragment>
              ))}
            </>
          )}
          <dt className="mt-1 border-t border-neutral-900 pt-1 text-base font-semibold">
            {o.taxCents > 0 ? t('Total incl. tax') : t('Total')}
          </dt>
          <dd className="mt-1 border-t border-neutral-900 pt-1 text-end text-base font-semibold">
            {money(o.totalCents)}
          </dd>
          {refunded > 0 && (
            <>
              <dt className="text-neutral-500">{t('Refunded')}</dt>
              <dd className="text-end text-neutral-500">
                <bdi>−{money(refunded)}</bdi>
              </dd>
            </>
          )}
        </dl>

        <footer className="space-y-1 border-t border-neutral-200 pt-4 text-xs text-neutral-600">
          {o.taxCents > 0 && o.taxesIncluded && <p>{t('Prices include tax.')}</p>}
          <p>
            {paid ? t('Paid') : t('Payment pending')}
            {o.paymentMethodName ? ` · ${o.paymentMethodName}` : ''}
          </p>
          {!paid && !o.cancelledAt && o.paymentInstructions && (
            <p className="whitespace-pre-line wrap-anywhere">{o.paymentInstructions}</p>
          )}
        </footer>
      </article>
    </Frame>
  )
}
