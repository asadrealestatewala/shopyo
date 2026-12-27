// The front page's contact form, through the real app with an in-memory database and a stand-in for Resend
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { after, before, test } from 'node:test'

const sent: Record<string, unknown>[] = []
const resend = createServer((req, res) => {
  let body = ''
  req.on('data', (chunk) => (body += String(chunk)))
  req.on('end', () => {
    sent.push(JSON.parse(body) as Record<string, unknown>)
    res.setHeader('content-type', 'application/json').end('{"id":"1"}')
  })
})
await new Promise<void>((done) => resend.listen(0, '127.0.0.1', done))

// Set before the modules load: they read these when first imported
process.env.DATABASE_URL = 'pglite:memory'
process.env.SHOPNEX_SECRET = 'test-secret-test-secret-test-secret-0123'
process.env.TENANCY_MODE = 'multi'
process.env.ROOT_DOMAIN = 'shops.example.test'
process.env.APP_URL = 'https://shops.example.test'
process.env.RESEND_API_KEY = 'test'
process.env.RESEND_API_URL = `http://127.0.0.1:${String((resend.address() as { port: number }).port)}/emails`

const { db, prepareDatabase, requireEmbeddedDatabase } = await import('@shopnex/db')
requireEmbeddedDatabase()
const { user } = await import('@shopnex/core/schema')
const { app } = await import('../src/app')

const post = (body: unknown, ip = '10.0.0.1', type = 'application/json') =>
  app.request('/api/contact', {
    method: 'POST',
    headers: { 'content-type': type, 'x-forwarded-for': ip },
    body: JSON.stringify(body),
  })
const good = {
  name: 'Ayesha\r\nBcc: x@example.test',
  email: 'ayesha@example.test',
  message: 'How do I add a size?\n<b>Thanks</b>',
}

before(async () => {
  await prepareDatabase()
  await db.insert(user).values({ id: 'boss', name: 'Boss', email: 'boss@example.test', role: 'superadmin' })
  await db.insert(user).values({ id: 'seller', name: 'Seller', email: 'seller@example.test' })
})
after(() => resend.close())

test('a message reaches the platform owner only, with the visitor as the reply address', async () => {
  assert.equal((await post(good)).status, 200)
  assert.equal(sent.length, 1)
  assert.deepEqual(sent[0]!.to, ['boss@example.test'])
  assert.equal(sent[0]!.reply_to, 'ayesha@example.test')
  assert.ok(String(sent[0]!.html).includes('How do I add a size?<br>&#60;b&#62;Thanks'))
  assert.ok(!/[\r\n]/.test(String(sent[0]!.subject)))
})

test('bad input, another content type and a filled-in hidden field send nothing', async () => {
  assert.equal((await post({ ...good, email: 'nope' }, '10.0.0.2')).status, 400)
  assert.equal((await post(good, '10.0.0.2', 'text/plain')).status, 415)
  assert.equal((await post({ ...good, website: 'spam' }, '10.0.0.2')).status, 200)
  assert.equal(sent.length, 1)
})

test('one visitor can send five an hour', async () => {
  const statuses = []
  for (let i = 0; i < 6; i++) statuses.push((await post(good, '10.0.0.3')).status)
  assert.deepEqual(statuses, [200, 200, 200, 200, 200, 429])
})
