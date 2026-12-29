// Resham's rail, fabric notes, prices and social icons, rendered from their real files.
import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { MoneyDrop, SafeHtml } from '../src/core/drops'
import { RENDER, createLiquid, type RenderData, type SectionObject } from '../src/core/liquid'

const dir = new URL('../themes/resham', import.meta.url).pathname

const product = (title: string, more: Record<string, unknown> = {}) => ({
  title,
  url: `/products/${title}`,
  featured_image: { src: `/${title}.jpg`, alt: title },
  available: true,
  has_only_default_variant: true,
  selected_or_first_available_variant: { id: `v-${title}` },
  price_min: 100,
  ...more,
})
const block = (id: string, type: string, settings: Record<string, unknown> = {}): SectionObject['blocks'][number] => ({
  id,
  type,
  settings,
  shopify_attributes: new SafeHtml(`data-block-id="${id}"`),
})
const section = (
  type: string,
  settings: Record<string, unknown>,
  blocks: SectionObject['blocks'] = [],
): SectionObject => ({ id: 's1', type, settings, blocks, block_order: blocks.map((b) => b.id) })

function render(
  s: SectionObject,
  products: ReturnType<typeof product>[] = [],
  { design = false, settings = {} }: { design?: boolean; settings?: Record<string, unknown> } = {},
  template = "{% sections 'home' %}",
) {
  const data: RenderData = { sections: () => [s], section: () => s }
  return createLiquid('resham', dir).parseAndRender(
    template,
    {},
    {
      globals: {
        [RENDER]: data,
        collections: { all: { products } },
        request: { design_mode: design },
        settings,
        shop: { name: 'Demo' },
        linklists: {},
      },
    },
  )
}
const count = (html: string, what: RegExp) => [...html.matchAll(what)].length

describe('rail', () => {
  test('hangs the products that have a photo, up to the limit', async () => {
    const html = await render(section('rail', { limit: 2, moving: true }), [
      product('a', { featured_image: null }),
      product('b'),
      product('c'),
      product('d'),
    ])
    assert.equal(count(html, /data-show-photo/g), 2)
    assert.match(html, /href="\/products\/b"[\s\S]*href="\/products\/c"/)
    assert.doesNotMatch(html, /products\/(a|d)"/)
    assert.match(html, /data-scene="[^"]*scene\.js/)
  })

  test('adds a simple product to the cart, opens one with options, and sells nothing that is sold out', async () => {
    const html = await render(section('rail', {}), [
      product('simple'),
      product('options', { has_only_default_variant: false }),
      product('gone', { available: false }),
    ])
    assert.match(html, /data-add-to-cart="v-simple"/)
    assert.equal(count(html, /data-add-to-cart/g), 1)
    assert.match(html, /<a href="\/products\/options" class="btn/)
  })

  test('without photos it hangs plain prints and offers nothing to buy', async () => {
    const html = await render(section('rail', { heading: 'Hi' }))
    assert.equal(count(html, /print-\d\.webp/g), 3)
    assert.doesNotMatch(html, /data-show-item|data-add-to-cart/)
  })

  test('with moving switched off the 3D scene is never asked for', async () => {
    assert.doesNotMatch(await render(section('rail', { moving: false }), [product('a')]), /data-scene/)
  })
})

describe('fabric notes', () => {
  const notes = section('notes', {}, [block('n1', 'note', { heading: 'Wash cold' }), block('n2', 'note')])

  test('customers see only the notes that say something', async () => {
    const html = await render(notes)
    assert.match(html, /Wash cold/)
    assert.doesNotMatch(html, /data-block-id="n2"/)
    assert.doesNotMatch(await render(section('notes', {}, [block('n2', 'note')])), /<section/)
  })

  test('the theme editor shows the empty ones too', async () => {
    assert.match(await render(notes, [], { design: true }), /data-block-id="n2"/)
  })
})

test('the price struck through is the cheapest one, so a sale never looks bigger than it is', async () => {
  const rs = (amount: number) =>
    new MoneyDrop({ amountMinor: amount, amount: String(amount), currencyCode: 'PKR' } as never)
  const p = product('a', { price_min: rs(5600), compare_at_price_min: rs(6800), compare_at_price_max: rs(8000) })
  const html = await createLiquid('resham', dir).parseAndRender("{% render 'price', product: p %}", { p })
  assert.match(html, /<s [^>]*>[^<]*6,800/)
  assert.doesNotMatch(html, /8,000/)
})

test('social icons show only for the links that are set, once, with or without a social column', async () => {
  const icons = async (settings: Record<string, unknown>, ...types: string[]) =>
    count(
      await render(
        section(
          'footer',
          {},
          types.map((t) => block(t, t, { heading: 'Visit', text: 'Hi' })),
        ),
        [],
        { settings },
        "{% section 'footer' %}",
      ),
      /aria-label="Instagram"/g,
    )
  const on = { instagram_url: 'https://ig.test/x' }
  assert.deepEqual(await Promise.all([icons(on), icons(on, 'text'), icons(on, 'text', 'social')]), [1, 1, 1])
  assert.equal(await icons({ instagram_url: '' }, 'text', 'social'), 0)
})
