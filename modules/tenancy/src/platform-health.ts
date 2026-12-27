import { readFile, statfs } from 'node:fs/promises'
import { join } from 'node:path'
import { sql } from 'drizzle-orm'
import { z } from 'zod'
import { all, db } from '@shopnex/db'
import { platformMailOn } from './platform-mail'

// Whether the parts of this install work, for its owner (super admins). It only reports what can be measured from here;
// what can't be known is null, never a guess.

const EMAIL_DAYS = 7
// The worker sends within seconds, so an email that has been due for longer is stuck
const EMAIL_LATE_MINUTES = 15

const dataDir = () => process.env.DATA_DIR || '/data'

// deploy/shopyo/backup.sh writes this file once the nightly copy is complete
export const LAST_BACKUP_FILE = 'last-backup.json'
const backupRecord = z.object({ at: z.coerce.date(), bytes: z.number().int().positive() })

async function lastBackup() {
  try {
    return backupRecord.parse(JSON.parse(await readFile(join(dataDir(), LAST_BACKUP_FILE), 'utf8')))
  } catch {
    return null
  }
}

async function disk() {
  try {
    const { bavail, blocks, bsize } = await statfs(dataDir())
    return { freeBytes: bavail * bsize, totalBytes: blocks * bsize }
  } catch {
    return null
  }
}

// The customers' shops are a separate program next to this one (deploy/start.sh). Null where its port isn't known
async function storefront() {
  const port = process.env.STOREFRONT_PORT
  if (!port) return null
  try {
    const res = await fetch(`http://127.0.0.1:${port}/`, { redirect: 'manual', signal: AbortSignal.timeout(5000) })
    await res.body?.cancel()
    return { ok: res.status < 500 }
  } catch {
    return { ok: false }
  }
}

async function databaseAndEmail() {
  const started = performance.now()
  await db.execute(sql`select 1`)
  const answeredInMs = Math.max(1, Math.round(performance.now() - started))
  const [size, email] = await all(db, [
    () => db.execute<{ bytes: string }>(sql`select pg_database_size(current_database())::bigint as bytes`),
    () =>
      db.execute<{ sent: number; failed: number; late: number }>(sql`
      select count(*) filter (where d.status = 'sent' and d.created_at >= now() - make_interval(days => ${EMAIL_DAYS}))::int as sent,
             count(*) filter (where d.status = 'failed' and d.created_at >= now() - make_interval(days => ${EMAIL_DAYS}))::int as failed,
             count(*) filter (where d.status = 'pending'
                              and d.next_attempt_at < now() - make_interval(mins => ${EMAIL_LATE_MINUTES}))::int as late
      from email_deliveries d`),
  ])
  return {
    database: { answeredInMs, bytes: Number(size.rows[0]?.bytes ?? 0) },
    // Order emails only: sign-up and password emails aren't recorded
    orderEmails: { days: EMAIL_DAYS, ...(email.rows[0] ?? { sent: 0, failed: 0, late: 0 }) },
  }
}

export async function health() {
  const [measured, shopPages, space, backup] = await Promise.all([
    databaseAndEmail(),
    storefront(),
    disk(),
    lastBackup(),
  ])
  return {
    checkedAt: new Date(),
    runningSince: new Date(Date.now() - process.uptime() * 1000),
    ...measured,
    storefront: shopPages,
    /** Whether the platform's own email account is connected */
    emailOn: platformMailOn(),
    disk: space,
    backup,
  }
}
