// A shop's social media pages: the networks a storefront shows an icon for, and what people type (a link, "@name" or
// "name") turned into the full address of the page. Browser-safe, no dependencies.

export const SOCIAL_NETWORKS = ['facebook', 'instagram', 'tiktok', 'youtube', 'pinterest', 'x'] as const
export type SocialNetwork = (typeof SOCIAL_NETWORKS)[number]

/**
 * What a shop shows, per network: the full address, or '' for an icon the shop switched off. A network that is not in it
 * was never set for the shop, so a theme's own setting decides.
 */
export type SocialLinks = Partial<Record<SocialNetwork, string>>

export const SOCIAL_NAMES: Record<SocialNetwork, string> = {
  facebook: 'Facebook',
  instagram: 'Instagram',
  tiktok: 'TikTok',
  youtube: 'YouTube',
  pinterest: 'Pinterest',
  x: 'X (Twitter)',
}

// The sites a network's links are on (subdomains too: m.facebook.com, vm.tiktok.com), and where a bare name leads
const SITES: Record<SocialNetwork, { hosts: RegExp; page: (name: string) => string }> = {
  facebook: {
    hosts: /^(.+\.)?(facebook\.com|fb\.com|fb\.me)$/,
    page: (name) => `https://www.facebook.com/${name}`,
  },
  instagram: { hosts: /^(.+\.)?(instagram\.com|instagr\.am)$/, page: (name) => `https://www.instagram.com/${name}` },
  tiktok: { hosts: /^(.+\.)?tiktok\.com$/, page: (name) => `https://www.tiktok.com/@${name}` },
  youtube: { hosts: /^(.+\.)?(youtube\.com|youtu\.be)$/, page: (name) => `https://www.youtube.com/@${name}` },
  // Pinterest has country sites: pinterest.co.uk, pinterest.de
  pinterest: {
    hosts: /^(.+\.)?(pinterest\.(com|[a-z]{2}|com?\.[a-z]{2})|pin\.it)$/,
    page: (name) => `https://www.pinterest.com/${name}`,
  },
  x: { hosts: /^(.+\.)?(x\.com|twitter\.com)$/, page: (name) => `https://x.com/${name}` },
}

// Added when a link is copied from an app; they say who shared it, not which page it is
const TRACKING = /^(utm_.*|igsh|igshid|mibextid|fbclid|si|_t|_r)$/

/** The full https address of the page, or null when what was typed isn't a page on that network */
export function socialLink(network: SocialNetwork, typed: string | null | undefined): string | null {
  const text = (typed ?? '').trim()
  if (!text) return null
  const { hosts, page } = SITES[network]
  if (/^@?[\w.-]{1,100}$/.test(text)) {
    const name = text.replace(/^@/, '')
    // "instagram.com" on its own is the site, not a page on it
    return /\w/.test(name) && !hosts.test(name.toLowerCase()) ? page(name) : null
  }
  let url: URL
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`)
  } catch {
    return null
  }
  if (!hosts.test(url.hostname) || url.username || url.password || url.port) return null
  if (!/[^/]/.test(url.pathname)) return null
  for (const key of [...url.searchParams.keys()]) if (TRACKING.test(key)) url.searchParams.delete(key)
  return `https://${url.hostname}${url.pathname}${url.search}`
}
