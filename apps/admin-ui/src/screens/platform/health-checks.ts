import { formatDateTime } from '@/lib/format'
import type { Outputs } from '@/lib/orpc'

export type Health = Outputs['admin']['platform']['health']

/** `unknown` is said plainly instead of being counted as working */
export type HealthState = 'good' | 'look' | 'bad' | 'unknown'
export type HealthCheck = { name: string; state: HealthState; detail: string }

const HOUR = 3_600_000
// The copy is made every night, so an older one means last night's didn't happen
const BACKUP_LATE_HOURS = 30
const SLOW_DATABASE_MS = 1000

export function formatBytes(bytes: number) {
  const units = ['KB', 'MB', 'GB', 'TB']
  let value = bytes / 1024
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit++
  }
  return `${value >= 10 ? Math.round(value) : Math.round(value * 10) / 10} ${units[unit]}`
}

const emails = (n: number) => (n === 1 ? '1 order email' : `${n.toLocaleString('en')} order emails`)

/** What the server measured, in words the owner can act on */
export function healthChecks(h: Health, now = new Date()): HealthCheck[] {
  const checks: HealthCheck[] = [
    {
      name: 'Admin',
      state: 'good',
      detail: `Working. Last started ${formatDateTime(h.runningSince, 'en')}.`,
    },
    h.storefront
      ? h.storefront.ok
        ? { name: 'Sellers’ shops', state: 'good', detail: 'Working. The shop pages answer.' }
        : { name: 'Sellers’ shops', state: 'bad', detail: 'Not answering. Customers may not be able to open shops.' }
      : { name: 'Sellers’ shops', state: 'unknown', detail: 'Can’t be checked on this server.' },
    {
      name: 'Database',
      state: h.database.answeredInMs > SLOW_DATABASE_MS ? 'look' : 'good',
      detail: `${h.database.answeredInMs > SLOW_DATABASE_MS ? 'Slow' : 'Working'}. It answered in ${h.database.answeredInMs.toLocaleString('en')} ms and holds ${formatBytes(h.database.bytes)}.`,
    },
    emailCheck(h),
  ]
  if (h.disk) {
    const free = h.disk.freeBytes / h.disk.totalBytes
    checks.push({
      name: 'Server space',
      state: free < 0.1 ? 'bad' : free < 0.2 ? 'look' : 'good',
      detail: `${formatBytes(h.disk.freeBytes)} free of ${formatBytes(h.disk.totalBytes)}.${free < 0.2 ? ' Photos and backups need room, so make some soon.' : ''}`,
    })
  }
  checks.push(backupCheck(h, now))
  return checks
}

function emailCheck({ emailOn, orderEmails: { days, sent, failed, late } }: Health): HealthCheck {
  const problems = [failed && `${emails(failed)} couldn’t be sent`, late && `${emails(late)} waiting too long`].filter(
    Boolean,
  )
  if (!emailOn) {
    return {
      name: 'Emails',
      state: 'look',
      detail: 'Shopyo’s email account isn’t connected, so sign-up and password emails don’t go out.',
    }
  }
  return {
    name: 'Emails',
    state: problems.length ? 'look' : 'good',
    detail: `Switched on. In the last ${days} days: ${emails(sent)} sent${problems.length ? `, ${problems.join(', ')}` : ', none failed'}.`,
  }
}

function backupCheck({ backup }: Health, now: Date): HealthCheck {
  const name = 'Last backup'
  if (!backup) {
    return { name, state: 'unknown', detail: 'Not known yet. It shows here after the next nightly backup.' }
  }
  const made = `${formatDateTime(backup.at, 'en')}, ${formatBytes(backup.bytes)}.`
  return now.getTime() - new Date(backup.at).getTime() > BACKUP_LATE_HOURS * HOUR
    ? { name, state: 'bad', detail: `${made} No newer backup was recorded, so last night’s may have failed.` }
    : { name, state: 'good', detail: made }
}

export function healthHeadline(checks: HealthCheck[]) {
  const problems = checks.filter((c) => c.state === 'bad' || c.state === 'look').length
  if (problems) return problems === 1 ? '1 thing needs a look' : `${problems} things need a look`
  return checks.some((c) => c.state === 'unknown') ? 'Everything we could check is working' : 'Everything is working'
}
