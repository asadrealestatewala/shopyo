// For the storefront language picker, each language named in English and in itself, so sellers and customers both find theirs.
// Urdu is second: most shops here sell to people who read it. Any valid tag can still be set through the API.
const CODES = [
  'en',
  'ur',
  'fr',
  'de',
  'es',
  'it',
  'pt-BR',
  'pt-PT',
  'nl',
  'pl',
  'sv',
  'da',
  'nb',
  'fi',
  'cs',
  'ro',
  'hu',
  'el',
  'tr',
  'ru',
  'uk',
  'ja',
  'ko',
  'zh-Hans',
  'zh-Hant',
  'th',
  'vi',
  'id',
  'hi',
]

const english = new Intl.DisplayNames(['en'], { type: 'language' })

/** Named in English and in itself: Urdu (اردو) */
const label = (code: string) => {
  const name = english.of(code) ?? code
  const own = new Intl.DisplayNames([code], { type: 'language' }).of(code) ?? code
  return own === name ? name : `${name} (${own})`
}

/** The options for the picker, with the shop's current language included even when it isn't in the list */
export function languageOptions(current?: string) {
  const codes = current && !CODES.includes(current) ? [current, ...CODES] : CODES
  return codes.map((code) => ({ value: code, label: label(code) }))
}
