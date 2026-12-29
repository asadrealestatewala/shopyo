// Rang's shades (on tiles, cards and the product page), cover and social icons, rendered from their real files.
import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { SafeHtml } from '../src/core/drops'
import { RENDER, createLiquid, type RenderData, type SectionObject } from '../src/core/liquid'

const dir = new URL('../themes/rang', import.meta.url).pathname
const SHADES = 'Anaar #9c1f1c\r\nDeep red: #7d1518\nPeach #f0a582\nBad blue\nTrick #fff;color:red'

/** A product with one option, one variant for each value; a value ending in "!" is sold out */
const product = (title: string, values: string[], option = 'Shade') => {
  const handle = title.toLowerCase().replaceAll(' ', '-')
  const all = values.map((v) => ({ name: v.replace('!', ''), available: !v.endsWith('!'), selected: false }))
  return {
    title,
    handle,
    url: `/products/${handle}`,
    featured_image: { src: `/${handle}.jpg`, alt: title },
    available: all.some((v) => v.available),
    options_with_values: [{ name: option, values: all }],
    variants: all.map((v) => ({
      available: v.available,
      options: [v.name],
      url: `/products/${handle}?variant=${v.name}`,
    })),
  }
}
const section = (
  type: string,
  settings: Record<string, unknown>,
  blocks: SectionObject['blocks'] = [],
): SectionObject => ({ id: 's1', type, settings, blocks, block_order: blocks.map((b) => b.id) })

function render(
  s: SectionObject,
  products: ReturnType<typeof product>[],
  { design = false, settings = {} }: { design?: boolean; settings?: Record<string, unknown> } = {},
  template = "{% sections 'home' %}",
) {
  const data: RenderData = { sections: () => [s], section: () => s }
  return createLiquid('rang', dir).parseAndRender(
    template,
    { products },
    {
      globals: {
        [RENDER]: data,
        collections: { all: { products } },
        request: { design_mode: design },
        settings: { shade_colors: SHADES, ...settings },
        shop: { name: 'Demo' },
        linklists: {},
      },
    },
  )
}
const none = section('cover', {})

describe('shade colors', () => {
  const color = (name: string) =>
    render(none, [], {}, `{% render 'shade-color', name: ${JSON.stringify(name)} %}`).then((html) => html.trim())

  test('a name finds its color whatever its capitals and spaces, with or without a colon', async () => {
    assert.equal(await color('ANAAR'), '#9c1f1c')
    assert.equal(await color('Deep  Red'), '#7d1518')
  })

  test('part of a name, an unknown one, and a line that is not a color give nothing', async () => {
    for (const name of ['red', 'Deep', 'Bad blue', 'Trick', '', '30 ml']) assert.equal(await color(name), '', name)
  })
})

describe('shades', () => {
  const shop = [product('Lipstick', ['Anaar', 'Deep red!', '30 ml']), product('Blush', ['Peach', 'Anaar', 'Deep red'])]

  test('one tile for each shade that can be bought, opening its product with it chosen', async () => {
    const html = await render(section('shades', {}), shop)
    assert.deepEqual(
      [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]),
      ['/products/lipstick?variant=Anaar', '/products/blush?variant=Peach', '/products/blush?variant=Deep red'],
    )
  })

  test('with fewer than three customers see nothing; the theme editor shows an example', async () => {
    const few = [product('Lipstick', ['Anaar'])]
    assert.doesNotMatch(await render(section('shades', { heading: 'Pick' }), few), /Pick|class="shade"/)
    assert.match(await render(section('shades', {}), few, { design: true }), /class="shade"[\s\S]*Deep red/)
  })

  test('a card shows up to five and how many more, and none for a product without shades', async () => {
    const dots = (p: ReturnType<typeof product>, settings = {}) =>
      render(none, [p], { settings }, "{% render 'shade-dots', product: products[0] %}")
    const names = ['A', 'B', 'C', 'D', 'E', 'F', 'G']
    const html = await dots(product('Tint', names), { shade_colors: names.map((n) => `${n} #111111`).join('\n') })
    assert.equal([...html.matchAll(/class="dot"/g)].length, 5)
    assert.match(html, /\+2/)
    assert.equal((await dots(product('Serum', ['30 ml', '50 ml'], 'Size'))).trim(), '')
  })
})

test('the cover shows up to three products in stock, and still its heading and button without any', async () => {
  const cover = section('cover', { button_label: 'Shop', button_link: '/products' })
  const html = await render(cover, [
    product('Gone', ['A!']),
    ...['One', 'Two', 'Three', 'Four'].map((t) => product(t, ['A'])),
  ])
  assert.deepEqual(
    [...html.matchAll(/alt="([^"]+)"/g)].map((m) => m[1]),
    ['One', 'Two', 'Three'],
  )
  const empty = await render(cover, [])
  assert.match(empty, />Demo<\/h2>[\s\S]*>Shop<\/a>/)
  assert.doesNotMatch(empty, /<img/)
})

test('social icons show only for the links that are set, once, with or without a social column', async () => {
  const column = (type: string) => ({
    id: type,
    type,
    settings: { heading: 'Visit', text: 'Hi' },
    shopify_attributes: new SafeHtml(''),
  })
  const icons = async (settings: Record<string, unknown>, ...types: string[]) =>
    (await render(section('footer', {}, types.map(column)), [], { settings }, "{% section 'footer' %}")).match(
      /aria-label="Instagram"/g,
    )?.length ?? 0
  const on = { instagram_url: 'https://ig.test/x' }
  assert.deepEqual(await Promise.all([icons(on), icons(on, 'text'), icons(on, 'text', 'social')]), [1, 1, 1])
  assert.equal(await icons({ instagram_url: '' }, 'text', 'social'), 0)
})
