const DAY_MS = 24 * 60 * 60 * 1000

/** Days left, counting the one that has started: 1 on the last day, 0 once it is over */
export const daysLeft = (endsAt: Date | string, now = Date.now()) =>
  Math.max(0, Math.ceil((new Date(endsAt).getTime() - now) / DAY_MS))

/** From here on the seller is told on every page */
export const SOON_DAYS = 3
