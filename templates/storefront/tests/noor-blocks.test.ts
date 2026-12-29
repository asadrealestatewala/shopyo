// Noor's routine steps, product with notes, and social icons, rendered from their real files.
import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { SafeHtml } from '../src/core/drops'
import { RENDER, createLiquid, type RenderData, type SectionObject } from '../src/core/liquid'

const dir = new URL('../themes/noor', import.meta.url).pathname

const product = (title: string, more: Record<string, unknown> = {}) => {
  const handle = title.toLowerCase().replaceAll(' ', '-')
  return {
    title,
    handle,
    type: '',
    tags: [] as string[],
    url: `/products/${handle}`,
    featured_image: { src: `/${handle}.jpg`, alt: title },
    available: true,
    has_only_default_variant: true,
    selected_or_first_available_variant: { id: `v-${handle}` },
    ...more,
  }
}
const block = (type: string, settings: Record<string, unknown>): SectionObject['blocks'][number] => ({
  id: String(settings.heading),
  type,
  settings,
  shopify_attributes: new SafeHtml(`data-block-id="${String(settings.heading)}"`),
})
const step = (heading: string, find: string, when = 'both') => block('step', { heading, find, when })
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
  return createLiquid('noor', dir).parseAndRender(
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

describe('routine', () => {
  const shop = [
    product('Night Cream'),
    product('Rice water', { type: 'Face wash' }),
    product('Glow', { tags: ['Serum'], has_only_default_variant: false }),
  ]

  test('a step shows the first product with its words in the name, type or tags; one without is left out', async () => {
    const html = await render(
      section('routine', { heading: 'Steps' }, [
        step('Clean', 'cleanser, face wash'),
        step('Treat', 'serum'),
        step('Protect', 'sunscreen'),
      ]),
      shop,
    )
    assert.match(html, /data-block-id="Clean"[\s\S]*href="\/products\/rice-water"/)
    assert.match(html, /data-block-id="Treat"[\s\S]*href="\/products\/glow"/)
    assert.doesNotMatch(html, /Protect/)
  })

  test('a product with choices opens its page; one without goes straight in the cart', async () => {
    const html = await render(section('routine', {}, [step('Clean', 'face wash'), step('Treat', 'serum')]), shop)
    assert.match(html, /data-add-to-cart="v-rice-water"/)
    assert.doesNotMatch(html, /data-add-to-cart="v-glow"/)
  })

  test('the exact name wins over a word found earlier', async () => {
    const html = await render(section('routine', {}, [step('A', 'Cream'), step('B', 'serum')]), [
      product('Night Cream'),
      product('Cream'),
      product('Serum'),
    ])
    assert.match(html, /data-add-to-cart="v-cream"/)
  })

  test('Morning and Night show only when a step is for one of them', async () => {
    const both = await render(section('routine', {}, [step('A', 'cream'), step('B', 'serum')]), shop)
    assert.doesNotMatch(both, /type="radio"/)
    const split = await render(section('routine', {}, [step('A', 'cream', 'night'), step('B', 'serum')]), shop)
    assert.equal([...split.matchAll(/type="radio"/g)].length, 2)
  })

  test('with fewer than two steps customers see nothing; the theme editor shows every step', async () => {
    const one = section('routine', { heading: 'Steps' }, [step('Clean', 'face wash'), step('Protect', 'sunscreen')])
    assert.doesNotMatch(await render(one, shop), /Steps|<li/)
    assert.match(await render(one, [], { design: true }), /data-block-id="Clean"[\s\S]*data-block-id="Protect"/)
  })
})

describe('product and notes', () => {
  test('shows the product named, with its notes', async () => {
    const html = await render(
      section('label', { heading: 'Hi', product: 'serum' }, [block('note', { heading: 'Glycerin', text: 'Moisture' })]),
      [product('Cream'), product('Clear Serum')],
    )
    assert.match(html, /href="\/products\/clear-serum"/)
    assert.match(html, /Glycerin[\s\S]*Moisture/)
  })

  test('without a name: the newest in stock with a photo', async () => {
    const html = await render(section('label', {}), [
      product('Gone', { available: false }),
      product('Plain', { featured_image: null }),
      product('Cream'),
    ])
    assert.match(html, /href="\/products\/cream"/)
    assert.match(html, />Demo<\/h2>/)
  })

  test('a shop without products still has its heading and button', async () => {
    const html = await render(section('label', { heading: 'Hi', button_label: 'Shop', button_link: '/products' }), [])
    assert.match(html, />Shop<\/a>/)
    assert.doesNotMatch(html, /<img/)
  })
})

test('social icons show only for the links that are set, once, with or without a social column', async () => {
  const icons = async (settings: Record<string, unknown>, ...types: string[]) =>
    (
      await render(
        section(
          'footer',
          {},
          types.map((type) => block(type, { heading: 'Visit', text: 'Hi' })),
        ),
        [],
        { settings },
        "{% section 'footer' %}",
      )
    ).match(/aria-label="Instagram"/g)?.length ?? 0
  const on = { instagram_url: 'https://ig.test/x' }
  assert.deepEqual(await Promise.all([icons(on), icons(on, 'text'), icons(on, 'text', 'social')]), [1, 1, 1])
  assert.equal(await icons({ instagram_url: '' }, 'text', 'social'), 0)
})
