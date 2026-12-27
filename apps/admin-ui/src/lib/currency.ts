import { CURRENCY_CODES } from '@shopnex/tenancy/contract'

/** For currency pickers: "USD — US Dollar", with the names in a language */
export function currencyOptionsIn(language: string) {
  const names = new Intl.DisplayNames([language, 'en'], { type: 'currency' })
  return CURRENCY_CODES.map((code) => ({ value: code, label: `${code} — ${names.of(code)}` }))
}
