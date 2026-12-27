// Pausing, closing, reopening and deleting a shop, and who is kept out while it isn't open.
import assert from 'node:assert/strict'
import { after, before, describe, test } from 'node:test'

process.env.TENANCY_MODE = 'multi'
process.env.ROOT_DOMAIN = 'shops.example.test'
const fx = await import('./fixtures')
const tenancy = await import('../src/index')
const { platformService, ShopStatusError } = tenancy
const { channelService, storefrontKeyService } = await import('@shopnex/channels')
const { shops } = await import('@shopnex/core/schema')
const { db, eq } = fx

const DAY = 86_400_000
const code = (expected: string) => (error: unknown) => error instanceof ShopStatusError && error.code === expected
const at = (slug: string) => new Headers({ 'x-forwarded-host': `${slug}.shops.example.test` })
const row = async (id: string) => (await db.select().from(shops).where(eq(shops.id, id)))[0]

before(() => fx.prepareDatabase())
after(() => fx.cleanup())

describe('pause, close, reopen', () => {
  test('a paused or closed shop is not served, by address or by key, and is again once reopened; the shop next to it never changes', async () => {
    const s = await fx.shop()
    const other = await fx.shop()
    await channelService.getDefault(s.id, db)
    const key = await storefrontKeyService.create(s.id, 'k', undefined, db)
    const byKey = new Headers({ 'x-shopnex-key': key.token })
    const reasons = async () =>
      Promise.all(
        [at(s.slug), byKey, at(other.slug)].map(async (h) => {
          const found = await tenancy.resolveStorefrontShop(h)
          return found.ok ? 'ok' : found.reason
        }),
      )
    assert.deepEqual(await reasons(), ['ok', 'ok', 'ok'])
    await tenancy.pauseShop(s.id, '  Please call us  ')
    assert.deepEqual(await reasons(), ['shop_unavailable', 'shop_unavailable', 'ok'])
    assert.equal((await row(s.id))!.statusNote, 'Please call us')
    await tenancy.closeShop(s.id, null)
    assert.deepEqual(await reasons(), ['shop_unavailable', 'shop_unavailable', 'ok'])
    assert.equal((await row(s.id))!.statusNote, null)
    await assert.rejects(tenancy.pauseShop(s.id, null), code('SHOP_CLOSED'))
    await tenancy.reopenShop(s.id)
    assert.deepEqual(await reasons(), ['ok', 'ok', 'ok'])
    const open = (await row(s.id))!
    assert.deepEqual([open.pausedAt, open.closedAt, open.statusNote], [null, null, null])
    assert.equal(tenancy.shopStatus((await row(other.id))!), 'open')
  })

  test('closing again keeps the first date, so the 30 days don’t start over; an unknown shop is refused', async () => {
    const closedAt = new Date(Date.now() - 10 * DAY)
    const s = await fx.shop({ closedAt })
    const again = await tenancy.closeShop(s.id, 'new words')
    assert.equal(again.closedAt!.getTime(), closedAt.getTime())
    assert.equal(again.statusNote, 'new words')
    for (const act of [tenancy.pauseShop('nope', null), tenancy.closeShop('nope', null), tenancy.reopenShop('nope')])
      await assert.rejects(act, code('SHOP_NOT_FOUND'))
  })

  test('someone in two shops starts in the one that isn’t closed', async () => {
    const u = await fx.user()
    const first = await fx.shop({ closedAt: new Date() })
    const second = await fx.shop()
    await fx.member(first.id, u.id, 'owner', new Date(Date.now() - DAY))
    await fx.member(second.id, u.id, 'owner')
    assert.equal((await tenancy.resolveAdminShop({ userId: u.id }))?.shop.id, second.id)
  })
})

describe('delete', () => {
  test('only after 30 days closed, and only with the shop’s name', async () => {
    const s = await fx.shop({ name: 'Sana Fashion' })
    await assert.rejects(tenancy.deleteShop(s.id, 'Sana Fashion'), code('NOT_DELETABLE'))
    await tenancy.pauseShop(s.id, null)
    await assert.rejects(tenancy.deleteShop(s.id, 'Sana Fashion'), code('NOT_DELETABLE'))
    await tenancy.closeShop(s.id, null)
    await assert.rejects(tenancy.deleteShop(s.id, 'Sana Fashion'), code('NOT_DELETABLE'))
    await db
      .update(shops)
      .set({ closedAt: new Date(Date.now() - 29 * DAY) })
      .where(eq(shops.id, s.id))
    await assert.rejects(tenancy.deleteShop(s.id, 'Sana Fashion'), code('NOT_DELETABLE'))
    await db
      .update(shops)
      .set({ closedAt: new Date(Date.now() - 31 * DAY) })
      .where(eq(shops.id, s.id))
    await assert.rejects(tenancy.deleteShop(s.id, 'sana'), code('NAME_MISMATCH'))
    assert.ok(await row(s.id))
  })

  test('takes the shop and says so to the other modules; its people and the other shops stay', async () => {
    const u = await fx.user()
    const s = await fx.shop({ closedAt: new Date(Date.now() - 31 * DAY) })
    const other = await fx.shop()
    await fx.member(s.id, u.id, 'owner')
    const mine = await fx.member(other.id, u.id, 'owner')
    const told: string[] = []
    tenancy.shopDeleted.on('test', (_conn, { shopId }) => void told.push(shopId))
    await tenancy.deleteShop(s.id, s.name)
    assert.equal(await row(s.id), undefined)
    assert.deepEqual(told, [s.id])
    assert.ok(await row(other.id))
    const access = await tenancy.resolveAdminShop({ userId: u.id, activeShopId: s.id })
    assert.deepEqual([access?.shop.id, access?.role], [mine.organizationId, 'owner'])
  })
})

test('the platform list shows and filters by status, and finds a shop by its owner’s email', async () => {
  const boss = await fx.user({ email: `find-${fx.unique()}@example.test` })
  const closed = await fx.shop({ closedAt: new Date(), pausedAt: new Date() })
  const paused = await fx.shop({ pausedAt: new Date(), statusNote: 'why' })
  await fx.member(paused.id, boss.id, 'owner')
  const ids = async (status: 'open' | 'paused' | 'closed') =>
    (await platformService.listShops({ limit: 100, offset: 0, status })).items.map((i) => i.id)
  assert.ok((await ids('closed')).includes(closed.id))
  assert.ok((await ids('paused')).includes(paused.id))
  assert.ok(!(await ids('paused')).includes(closed.id))
  assert.ok(!(await ids('open')).some((id) => id === closed.id || id === paused.id))
  const found = await platformService.listShops({ limit: 10, offset: 0, search: boss.email })
  assert.deepEqual(
    found.items.map((i) => [i.id, i.status, i.statusNote, i.deletableAt, i.url]),
    [[paused.id, 'paused', 'why', null, `https://${paused.slug}.shops.example.test`]],
  )
})
