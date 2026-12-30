// A product card's sale, in every theme: the struck price belongs to the size whose price is shown. Taking the
// highest regular price of any size made a sale look bigger than it is.
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { describe, test } from 'node:test'
import type { Product } from '@shopnex/storefront-sdk'
import { ProductDrop } from '../src/core/drops'
import { createLiquid } from '../src/core/liquid'

const root = new URL('../themes/', import.meta.url).pathname
const { themes } = JSON.parse(readFileSync(`${root}index.json`, 'utf8')) as { themes: string[] }

const rs = (amountMinor: number) => ({ amount: String(amountMinor), amountMinor, currencyCode: 'PKR' })
const range = (all: number[]) => ({ minVariantPrice: rs(Math.min(...all)), maxVariantPrice: rs(Math.max(...all)) })

/** A product with a size per [price, regular price] */
function product(...sizes: [price: number, was?: number][]) {
  const was = sizes.flatMap(([, w]) => w ?? [])
  return new ProductDrop({
    id: 'p',
    handle: 'lotion',
    title: 'Lotion',
    availableForSale: true,
    options: [],
    images: [],
    featuredImage: null,
    variants: sizes.map(([price, w], i) => ({
      id: `v${String(i)}`,
      title: `Size ${String(i)}`,
      availableForSale: true,
      price: rs(price),
      compareAtPrice: w === undefined ? null : rs(w),
      selectedOptions: [],
      image: null,
    })),
    priceRange: range(sizes.map(([price]) => price)),
    compareAtPriceRange: was.length ? range(was) : null,
  } as unknown as Product)
}

const struck = (p: ProductDrop) => p.was_price && Number(p.was_price.valueOf())

describe('the regular price next to the lowest one', () => {
  test('is the cheapest size’s own', () => {
    assert.equal(struck(product([800, 1000], [1500, 2000])), 1000)
    assert.equal(struck(product([1500, 2000], [800, 1000])), 1000)
  })
  test('is absent when only a dearer size is on sale', () => {
    const p = product([800], [1500, 2000])
    assert.equal(p.was_price, null)
    assert.equal(p.on_sale, true)
  })
  test('is absent when nothing is on sale', () => {
    assert.equal(product([600], [900]).on_sale, false)
    assert.equal(product([600], [900]).was_price, null)
    assert.equal(product([800, 800]).was_price, null)
    assert.equal(product([800, 700]).on_sale, false)
  })
  test('is the smallest claim when several sizes share the lowest price', () => {
    assert.equal(struck(product([800, 1200], [800, 1000])), 1000)
    assert.equal(product([800, 1200], [800]).was_price, null)
  })
})

describe('every theme’s product card', () => {
  for (const theme of themes) {
    const snippet = existsSync(`${root}${theme}/snippets/price.liquid`) ? 'price' : 'product-card'
    const render = async (p: ProductDrop) => {
      const html = String(
        await createLiquid(theme, `${root}${theme}`).parseAndRender(
          `{% render '${snippet}', product: product %}`,
          { product: p },
          { globals: { settings: {}, shop: { name: 'Demo', language: 'en' } } },
        ),
      )
      const s = /<s\b[^>]*>([\s\S]*?)<\/s>/.exec(html)
      return { html, struck: s ? s[1]!.replace(/\D/g, '') : null }
    }

    test(`${theme}: strikes the shown size’s regular price`, async () => {
      const { html, struck } = await render(product([800, 1000], [1500, 2000]))
      assert.equal(struck, '1000')
      assert.match(html, /From/)
      assert.doesNotMatch(html, /2,?000|-60%/)
    })
    test(`${theme}: no struck price when only a dearer size is on sale`, async () => {
      assert.equal((await render(product([800], [1500, 2000]))).struck, null)
    })
    test(`${theme}: one size on sale is unchanged`, async () => {
      const { html, struck } = await render(product([800, 1000]))
      assert.equal(struck, '1000')
      assert.doesNotMatch(html, /From/)
    })
    test(`${theme}: no file compares prices of different sizes`, () => {
      for (const file of readdirSync(`${root}${theme}`, { recursive: true, encoding: 'utf8' }))
        if (file.endsWith('.liquid'))
          assert.doesNotMatch(readFileSync(`${root}${theme}/${file}`, 'utf8'), /product\.compare_at_price/, file)
    })
  }
})
