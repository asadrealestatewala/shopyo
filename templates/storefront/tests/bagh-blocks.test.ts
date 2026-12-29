// Bagh's shelf, ingredient tiles and social icons, rendered from their real files.
import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { SafeHtml } from '../src/core/drops'
import { RENDER, createLiquid, type RenderData, type SectionObject } from '../src/core/liquid'

const dir = new URL('../themes/bagh', import.meta.url).pathname

const product = (title: string, tags: string[] = []) => ({
  title,
  tags,
  url: `/products/${title.toLowerCase().replaceAll(' ', '-')}`,
  featured_image: { src: `/${title}.jpg`, alt: title },
})
const tile = (heading: string, settings: Record<string, unknown> = {}): SectionObject['blocks'][number] => ({
  id: heading,
  type: 'ingredient',
  settings: { heading, drawing: 'neem', color: '#33542f', text_color: 'light', ...settings },
  shopify_attributes: new SafeHtml(`data-block-id="${heading}"`),
})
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
  return createLiquid('bagh', dir).parseAndRender(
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

describe('ingredient tiles', () => {
  const tiles = section('ingredients', { heading: 'Pick' }, [
    tile('Neem'),
    tile('Haldi'),
    tile('Rice'),
    tile('Rose', { link: '/pages/rose' }),
  ])

  test('customers see those a product has in its title or tags, and those with a link', async () => {
    const html = await render(tiles, [product('NEEM face wash'), product('Night oil', ['haldi'])])
    assert.match(html, /href="\/search\?q=Neem"/)
    assert.match(html, /href="\/search\?q=Haldi"/)
    assert.match(html, /href="\/pages\/rose"/)
    assert.doesNotMatch(html, /data-block-id="Rice"/)
  })

  test('with none to show, the heading goes too', async () => {
    const html = await render(section('ingredients', { heading: 'Pick' }, [tile('Neem')]), [product('Jacket')])
    assert.doesNotMatch(html, /Pick/)
  })

  test('the theme editor shows them all', async () => {
    const html = await render(tiles, [], { design: true })
    assert.match(html, /data-block-id="Neem"[\s\S]*data-block-id="Rice"/)
  })
})

describe('shelf', () => {
  test('stands up to five products on the shelf, and the shop name without a heading', async () => {
    const html = await render(
      section('shelf', {}),
      ['A', 'B', 'C', 'D', 'E', 'F'].map((t) => product(t)),
    )
    assert.equal([...html.matchAll(/class="niche/g)].length, 5)
    assert.match(html, />Demo<\/h2>/)
  })

  test('a shop without products still has its heading and button', async () => {
    const html = await render(section('shelf', { heading: 'Hi', button_label: 'Shop', button_link: '/products' }), [])
    assert.doesNotMatch(html, /niche/)
    assert.match(html, />Shop<\/a>/)
  })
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
