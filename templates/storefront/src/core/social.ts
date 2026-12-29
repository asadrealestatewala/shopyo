// The shop's social links (Settings → General → Social media), the same in every theme: they take the place of the theme's own
// `<network>_url` settings, which each theme shows as icons in its footer.
import { SOCIAL_NETWORKS } from '@shopnex/storefront-sdk/social'
import type { ThemeSettings } from '@shopnex/storefront-sdk/theme'

/** The theme's settings with the shop's links in them. '' = switched off; a network the shop never set keeps the theme's own link. */
export function withSocialLinks(settings: ThemeSettings, links: Record<string, string> | undefined): ThemeSettings {
  const mine = SOCIAL_NETWORKS.flatMap((network) => {
    const link = links?.[network]
    return link === undefined ? [] : [[`${network}_url`, link]]
  })
  return { ...settings, ...Object.fromEntries(mine) }
}
