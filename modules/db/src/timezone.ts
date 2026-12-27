import { sql } from 'drizzle-orm'
import type { Conn } from './index'

// Browsers report some zones under their old names ("Asia/Saigon"), which Node knows but a Postgres built without
// the legacy aliases rejects ("time zone not recognized"). Ask Postgres, try the current name, else use UTC.
const RENAMED: Record<string, string> = {
  'Asia/Saigon': 'Asia/Ho_Chi_Minh',
  'Asia/Calcutta': 'Asia/Kolkata',
  'Asia/Katmandu': 'Asia/Kathmandu',
  'Asia/Rangoon': 'Asia/Yangon',
  'America/Buenos_Aires': 'America/Argentina/Buenos_Aires',
  'Europe/Kiev': 'Europe/Kyiv',
}
const known = new Map<string, boolean>()
async function inPostgres(name: string, conn: Conn) {
  let ok = known.get(name)
  if (ok === undefined) {
    ok = (await conn.execute(sql`select 1 from pg_timezone_names where name = ${name}`)).rows.length > 0
    known.set(name, ok)
  }
  return ok
}

/** The name Postgres knows this browser timezone by; UTC when it knows none */
export async function resolveTimezone(timezone: string, conn: Conn) {
  for (const name of [timezone, RENAMED[timezone]]) if (name && (await inPostgres(name, conn))) return name
  return 'UTC'
}

/** The last `days` whole days in a timezone, oldest first, as YYYY-MM-DD, each with the matching day of the period before */
export function daysEndingToday(days: number, timezone: string, now = new Date()) {
  // en-CA formats as YYYY-MM-DD
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(now)
  const dayKey = (offset: number) => {
    const d = new Date(`${today}T00:00:00Z`)
    d.setUTCDate(d.getUTCDate() - offset)
    return d.toISOString().slice(0, 10)
  }
  return Array.from({ length: days }, (_, i) => ({
    date: dayKey(days - 1 - i),
    previousDate: dayKey(2 * days - 1 - i),
  }))
}
