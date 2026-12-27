// The WhatsApp button and the product share row, the same in every theme.
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { describe, test } from 'node:test'
import type { Product, Shop } from '@shopnex/storefront-sdk'
import { accountText } from '../src/core/account-text'
import { beforeBodyEnd, productShare, whatsappButton } from '../src/core/whatsapp'

const say = accountText('en', {})
const url = new URL('https://zari.example.com/products/lawn-kurta')
const shop = { name: 'Zari & Co', whatsappNumber: '923001234567' } as Shop
const product = { handle: 'lawn-kurta', title: 'Kurta "M" <b>' } as Product
const href = (html: string) =>
  new URL(/href="([^"]+)"/.exec(html)![1]!.replace(/&#(\d+);/g, (_, c) => String.fromCharCode(c)))

describe('the chat button', () => {
  test('is not there without a number, or with one that is not digits', () => {
    assert.equal(whatsappButton(null, null, url, say), '')
    assert.equal(whatsappButton({ ...shop, whatsappNumber: null }, null, url, say), '')
    assert.equal(whatsappButton({ ...shop, whatsappNumber: '"><script>' }, null, url, say), '')
  })

  test('opens a chat with the shop, about the product on a product page', () => {
    const home = href(whatsappButton(shop, null, url, say))
    assert.equal(home.origin + home.pathname, 'https://wa.me/923001234567')
    assert.equal(home.searchParams.get('text'), 'Hello Zari & Co, I have a question.')
    assert.equal(
      href(whatsappButton(shop, product, url, say)).searchParams.get('text'),
      'Hello Zari & Co, I\'d like to ask about Kurta "M" <b>:\nhttps://zari.example.com/products/lawn-kurta',
    )
  })

  test('goes just before the last closing body tag; a page without one keeps everything', () => {
    assert.equal(beforeBodyEnd('<body>"</body>"</BODY></html>', 'X'), '<body>"</body>"X</BODY></html>')
    assert.equal(beforeBodyEnd('<p>hi</p>', 'X'), '<p>hi</p>X')
    assert.equal(beforeBodyEnd('<body></body>', ''), '<body></body>')
  })
})

test('sharing needs no number, and a title cannot break out of the page', () => {
  const html = productShare(product, url, say)
  assert.equal(href(html).pathname, '/')
  assert.equal(href(html).searchParams.get('text'), 'Kurta "M" <b>\nhttps://zari.example.com/products/lawn-kurta')
  assert.doesNotMatch(html, /<b>/)
})

test('every theme shows the share row on its product page, once', () => {
  const themes = new URL('../themes/', import.meta.url)
  const names = readdirSync(themes, { withFileTypes: true }).filter((entry) => entry.isDirectory())
  assert.ok(names.length)
  for (const { name: theme } of names) {
    const page = readFileSync(new URL(`${theme}/templates/product.liquid`, themes), 'utf8')
    assert.equal(page.split('{{ product_share }}').length, 2, theme)
  }
})
