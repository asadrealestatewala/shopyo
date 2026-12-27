import assert from 'node:assert/strict'
import { test } from 'node:test'
import { formatBytes, healthChecks, healthHeadline, type Health } from '../src/screens/platform/health-checks'

const now = new Date('2026-12-27T12:00:00Z')
const GB = 1024 ** 3
const health = (patch: Partial<Health> = {}): Health => ({
  checkedAt: now,
  runningSince: new Date('2026-12-27T09:00:00Z'),
  database: { answeredInMs: 2, bytes: 45 * 1024 ** 2 },
  storefront: { ok: true },
  emailOn: true,
  orderEmails: { days: 7, sent: 12, failed: 0, late: 0 },
  disk: { freeBytes: 60 * GB, totalBytes: 100 * GB },
  backup: { at: new Date('2026-12-27T03:15:00Z'), bytes: 2 * 1024 ** 2 },
  ...patch,
})
const state = (name: string, patch: Partial<Health>) =>
  healthChecks(health(patch), now).find((c) => c.name === name)?.state

test('all is well only when every part was checked', () => {
  assert.equal(healthHeadline(healthChecks(health(), now)), 'Everything is working')
  assert.equal(healthHeadline(healthChecks(health({ backup: null }), now)), 'Everything we could check is working')
  assert.equal(healthHeadline(healthChecks(health({ emailOn: false }), now)), '1 thing needs a look')
})

test('a backup older than a night is a problem, and a missing one isn’t called good', () => {
  assert.equal(state('Last backup', { backup: { at: new Date('2026-12-26T03:15:00Z'), bytes: 1 } }), 'bad')
  assert.equal(state('Last backup', { backup: null }), 'unknown')
})

test('shops that don’t answer, emails that fail or wait, a full disk and a slow database stand out', () => {
  assert.equal(state('Sellers’ shops', { storefront: { ok: false } }), 'bad')
  assert.equal(state('Sellers’ shops', { storefront: null }), 'unknown')
  assert.equal(state('Emails', { orderEmails: { days: 7, sent: 1, failed: 1, late: 0 } }), 'look')
  assert.equal(state('Emails', { orderEmails: { days: 7, sent: 1, failed: 0, late: 2 } }), 'look')
  assert.equal(state('Server space', { disk: { freeBytes: 5 * GB, totalBytes: 100 * GB } }), 'bad')
  assert.equal(state('Server space', { disk: { freeBytes: 15 * GB, totalBytes: 100 * GB } }), 'look')
  assert.equal(state('Server space', { disk: null }), undefined)
  assert.equal(state('Database', { database: { answeredInMs: 1500, bytes: 1 } }), 'look')
})

test('sizes read in the largest sensible unit', () => {
  assert.deepEqual([512, 45 * 1024 ** 2, 1.5 * GB].map(formatBytes), ['0.5 KB', '45 MB', '1.5 GB'])
})
