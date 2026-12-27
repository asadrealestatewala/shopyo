// What a page read from right to left needs whichever theme draws it: `{{ content_for_header }}` adds it after the theme's own
// stylesheet. The themes themselves use logical properties (start/end), so most of the mirroring happens by itself.
import { languageDirection } from '@shopnex/storefront-sdk/i18n'

const base = `
[dir=rtl]{--toward-end:-1}
[dir=rtl] .rtl-flip{transform:scaleX(-1)}
[dir=rtl] :is(a[href^="tel:"],a[href^="mailto:"]){direction:ltr;unicode-bidi:isolate}
[dir=rtl] input:is([type=tel],[type=email],[type=url]){direction:ltr;text-align:right}
[dir=rtl] :is(.rte,.ks-rte,.content) :is(p,li,h2,h3,h4){unicode-bidi:plaintext}`

// Urdu is read in Nastaliq, which few phones have for web pages. The font file (served by the app, like the checkout's) is asked for
// only when a page shows Urdu letters. Its lines are tall: a theme's tight line heights would cut them. Letter spacing would
// pull joined letters apart, and there are no capitals or italics.
const urdu = `
@font-face{font-family:"Shopyo Nastaliq";src:url(/fonts/noto-nastaliq-urdu.woff2) format("woff2");font-weight:400 700;font-display:swap;unicode-range:U+0600-06FF,U+0750-077F,U+08A0-08FF,U+200C-200F,U+FB50-FDFF,U+FE70-FEFF}
:lang(ur) body,:lang(ur) body *{font-family:"Shopyo Nastaliq",var(--font-sans,var(--font-body,var(--bs-body-font-family,system-ui))),sans-serif!important;line-height:2!important;letter-spacing:normal!important;font-style:normal!important}
:lang(ur) body .tight-line{line-height:1.4!important}`

/** The style tag for a language, or null for one read from left to right */
export function rtlStyles(language: string) {
  if (languageDirection(language) !== 'rtl') return null
  const isUrdu = language.toLowerCase().split('-')[0] === 'ur'
  return `<style>${base}${isUrdu ? urdu : ''}\n</style>`
}
