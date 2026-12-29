// 0070 moves the social links of each shop's live theme to the shop. Runs the real migrations on an in-memory PGlite: everything up
// to 0069, some shops with themes, then 0070.
import assert from 'node:assert/strict'
import { cp, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'

const folder = join(import.meta.dirname, '../migrations')
const TAG = '0070_shop_social_links'

test('0070: the live theme’s real links move to its own shop, switched on; everything else stays as it was', async () => {
  const journal = JSON.parse(await readFile(join(folder, 'meta/_journal.json'), 'utf8')) as {
    entries: { tag: string }[]
  }
  const at = journal.entries.findIndex((e) => e.tag === TAG)
  assert.notEqual(at, -1)
  const upTo = async (count: number) => {
    const dir = await mkdtemp(join(tmpdir(), 'shopnex-migrations-'))
    await cp(folder, dir, { recursive: true })
    await writeFile(
      join(dir, 'meta/_journal.json'),
      JSON.stringify({ ...journal, entries: journal.entries.slice(0, count) }),
    )
    return dir
  }
  const client = new PGlite()
  await migrate(drizzle({ client }), { migrationsFolder: await upTo(at) })

  const put = async (shop: string, role: string, settings: object | null) => {
    await client.query(`insert into shops (id, name, slug) values ($1, $1, $1) on conflict do nothing`, [shop])
    await client.query(
      `insert into shop_themes (shop_id, theme_id, name, role, draft, published) values ($1, 'maison', 'x', $2, $3::jsonb, $4::jsonb)`,
      [
        shop,
        role,
        JSON.stringify({ settings: { x_url: 'https://x.com/draft' }, pages: {} }),
        settings && JSON.stringify({ settings, pages: {} }),
      ],
    )
  }
  await put('a', 'live', {
    instagram_url: ' https://www.instagram.com/a ',
    facebook_url: 'https://www.facebook.com/profile.php?id=61',
    tiktok_url: '',
    youtube_url: null,
    pinterest_url: 'https://evil.com/pinterest.com/a',
    x_url: '@a',
  })
  await put('a', 'unpublished', { tiktok_url: 'https://www.tiktok.com/@old' })
  await put('b', 'live', { tiktok_url: 'https://www.tiktok.com/@b', instagram_url: 'https://www.instagram.com/' })
  await put('c', 'live', null)
  await put('d', 'live', { logo: '' })
  const themes = async () => (await client.query(`select * from shop_themes order by id`)).rows
  const before = await themes()

  await migrate(drizzle({ client }), { migrationsFolder: await upTo(at + 1) })
  const { rows } = await client.query<{ id: string; social_links: unknown }>(
    `select id, social_links from shops where id in ('a','b','c','d') order by id`,
  )
  assert.deepEqual(
    rows.map((r) => r.social_links),
    [
      {
        instagram: { url: 'https://www.instagram.com/a', on: true },
        facebook: { url: 'https://www.facebook.com/profile.php?id=61', on: true },
      },
      { tiktok: { url: 'https://www.tiktok.com/@b', on: true } },
      {},
      {},
    ],
  )
  assert.deepEqual(await themes(), before)
})
