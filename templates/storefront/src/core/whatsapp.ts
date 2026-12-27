// What the storefront adds for WhatsApp, the same in every theme: a button on every page that opens a chat with the shop
// (only when it gave a number in Settings → General → WhatsApp), and the share row a theme's product page shows with
// `{{ product_share }}`. Both are plain links that work without scripts; only "Copy link" needs one.
import type { Product, Shop } from '@shopnex/storefront-sdk'
import { whatsappLink } from '@shopnex/storefront-sdk/whatsapp'
import type { Say } from './account-text'
import { publicOrigin } from './shopnex'

const escape = (value: string) => value.replace(/[&"<>]/g, (c) => `&#${c.charCodeAt(0)};`)

const icon = (size: number) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/></svg>`

export const productUrl = (product: Pick<Product, 'handle'>, url: URL) =>
  `${publicOrigin(url)}/products/${encodeURIComponent(product.handle)}`

// Under every theme's cart drawer (the lowest is z-index 20), above the page. The footer gets room at its end, so the button
// never sits on its last links
const BUTTON_STYLE = `<style>
#shop-whatsapp{position:fixed;right:max(16px,env(safe-area-inset-right));bottom:max(16px,env(safe-area-inset-bottom));z-index:15;
display:flex;align-items:center;justify-content:center;gap:10px;box-sizing:border-box;height:56px;min-width:56px;padding:0 13px;border-radius:28px;
background:#0b7f4f;color:#fff;box-shadow:0 0 0 2px #fff,0 6px 20px rgb(0 0 0/.25);font:600 15px/1 system-ui,-apple-system,"Segoe UI",sans-serif;text-decoration:none}
[dir=rtl] #shop-whatsapp{right:auto;left:max(16px,env(safe-area-inset-left))}
#shop-whatsapp:hover{background:#075c39;color:#fff}
#shop-whatsapp:focus-visible{outline:3px solid #ffb81c;outline-offset:3px}
#shop-whatsapp span{display:none}
@media(min-width:768px){#shop-whatsapp{padding:0 22px 0 16px}#shop-whatsapp span{display:inline}}
footer:not(main footer,article footer)::after{content:"";display:block;grid-column:1/-1;height:72px}
@media print{#shop-whatsapp{display:none}}
</style>`

/** The chat button, for the end of every page; '' when the shop has no number. On a product page it asks about that product. */
export function whatsappButton(shop: Shop | null, product: Product | null, url: URL, say: Say): string {
  // Digits only (the API stores it so); checked again because it lands in a link
  if (!shop?.whatsappNumber || !/^\d{8,15}$/.test(shop.whatsappNumber)) return ''
  const text = product
    ? `${say('share.productQuestion', { shop: shop.name, product: product.title })}\n${productUrl(product, url)}`
    : say('share.question', { shop: shop.name })
  const label = escape(say('share.chat'))
  return (
    BUTTON_STYLE +
    `<a id="shop-whatsapp" href="${escape(whatsappLink(shop.whatsappNumber, text))}" target="_blank" rel="noopener" aria-label="${label}">${icon(30)}<span>${label}</span></a>`
  )
}

/** Puts `html` at the end of the page's body (a theme without a closing tag gets it at the very end) */
export function beforeBodyEnd(page: string, html: string) {
  if (!html) return page
  const end = page.toLowerCase().lastIndexOf('</body>')
  return end === -1 ? page + html : page.slice(0, end) + html + page.slice(end)
}

const SHARE_STYLE = `<style>
.shop-share{display:flex;flex-wrap:wrap;gap:8px;margin:16px 0}
.shop-share a,.shop-share button{flex:1 1 auto;white-space:nowrap;display:inline-flex;align-items:center;justify-content:center;gap:8px;box-sizing:border-box;min-height:44px;margin:0;
padding:8px 10px;border:1px solid color-mix(in oklab,currentColor 30%,transparent);border-radius:8px;background:transparent;color:inherit;font:inherit;font-size:14px;
line-height:1.3;letter-spacing:normal;text-transform:none;text-decoration:none;cursor:pointer}
.shop-share a:hover,.shop-share button:hover{border-color:currentColor;color:inherit}
.shop-share a:focus-visible,.shop-share button:focus-visible{outline:2px solid currentColor;outline-offset:2px}
.shop-share svg{flex:none}
</style>`

// Copies the product's address with the variant being looked at (themes keep it in ?variant=). Shown only when scripts run
const SHARE_SCRIPT = `<script type="module">
for(const b of document.querySelectorAll('.shop-share button')){b.hidden=false;const s=b.querySelector('span'),was=s.textContent;let t
b.addEventListener('click',async()=>{const u=new URL(b.dataset.url),v=new URLSearchParams(location.search).get('variant');if(v)u.searchParams.set('variant',v)
try{await navigator.clipboard.writeText(u.href)}catch{const i=document.createElement('textarea');i.value=u.href;i.style.cssText='position:fixed;opacity:0';document.body.append(i);i.select();const ok=document.execCommand('copy');i.remove();if(!ok)return}
s.textContent=b.dataset.copied;clearTimeout(t);t=setTimeout(()=>{s.textContent=was},2000)})}
</script>`

/** "Share on WhatsApp" (WhatsApp asks who to send it to) and "Copy link", for a theme's product page */
export function productShare(product: Product, url: URL, say: Say): string {
  const address = productUrl(product, url)
  return (
    SHARE_STYLE +
    `<div class="shop-share"><a href="${escape(whatsappLink(null, `${product.title}\n${address}`))}" target="_blank" rel="noopener">${icon(18)}<span>${escape(say('share.whatsapp'))}</span></a>` +
    `<button type="button" hidden data-url="${escape(address)}" data-copied="${escape(say('share.copied'))}"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3.6-3.6a4 4 0 0 0-5.7-5.7L12.5 5.8M14 10a4 4 0 0 0-5.7 0l-3.6 3.6a4 4 0 0 0 5.7 5.7l1.1-1.1"/></svg><span aria-live="polite">${escape(say('share.copy'))}</span></button></div>` +
    SHARE_SCRIPT
  )
}
