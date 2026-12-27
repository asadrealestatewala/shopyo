// Records which host each request came in on, for core/shopnex (multi-tenant: the host picks the shop).
// The host is the Host header the proxy passes on (Caddy keeps the buyer's), never a client-set x-forwarded-host.
import { defineMiddleware } from 'astro:middleware'
import { readCountry, readLanguage } from './core/localization'
import { requestContext } from './core/shopnex'

// Multi-tenant: the admin's own host (APP_URL) has no shop, so its front page would be a dead end. Send it to the admin,
// which is where a visitor there is headed (sign in, or create a shop). Single shop: the storefront owns "/".
const adminHost = (() => {
  if (process.env.TENANCY_MODE !== 'multi' || !process.env.APP_URL) return null
  try {
    return new URL(process.env.APP_URL).host.toLowerCase()
  } catch {
    return null
  }
})()

// The shop is paused or closed (the API says which address has a shop that isn't open). Plain HTML, since its theme can't be read.
// 503, so search engines keep the pages of a shop that comes back.
const shopUnavailable = () =>
  new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">` +
      `<meta name="robots" content="noindex"><title>This shop isn’t open right now</title></head>` +
      `<body style="margin:0;min-height:100vh;display:grid;place-items:center;font:16px/1.5 system-ui,sans-serif;color:#06281a;background:#eefaf3;text-align:center">` +
      `<main style="padding:1.5rem;max-width:26rem"><h1 style="font-size:1.5rem;line-height:1.25;margin:0 0 .5rem">This shop isn’t open right now</h1>` +
      `<p style="margin:0;color:#3f5a4d">You can’t place an order here at the moment. If you already ordered, contact the seller directly.</p></main></body></html>`,
    {
      status: 503,
      headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'retry-after': '86400' },
    },
  )

export const onRequest = defineMiddleware((context, next) => {
  const host = (context.request.headers.get('host') ?? context.url.host).toLowerCase()
  if (adminHost && host === adminHost && context.url.pathname === '/') return context.redirect('/admin', 302)
  const forwarded = context.request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim()
  const protocol = forwarded === 'http' || forwarded === 'https' ? forwarded : context.url.protocol.slice(0, -1)
  const store = {
    host,
    origin: `${protocol}://${host}`,
    country: readCountry(context.cookies),
    language: readLanguage(context.cookies),
    shopUnavailable: false,
  }
  return requestContext.run(store, async () => {
    try {
      const response = await next()
      return store.shopUnavailable ? shopUnavailable() : response
    } catch (error) {
      if (store.shopUnavailable) return shopUnavailable()
      throw error
    }
  })
})
