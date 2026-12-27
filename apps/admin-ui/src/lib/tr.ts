// The seller's screens in the language the person picked (the user menu, or the log in page). The English text is the key, so a
// screen reads normally in code and anything without a translation yet shows in English.
import { createIsomorphicFn } from '@tanstack/react-start'
import { getCookie, getRequest } from '@tanstack/react-start/server'
import { languageDirection } from '@shopnex/storefront-sdk/i18n'

export const ADMIN_LANGUAGES = [
  { code: 'en', name: 'English' },
  { code: 'ur', name: 'اردو' },
] as const
export type AdminLanguage = (typeof ADMIN_LANGUAGES)[number]['code']

const COOKIE = 'shopyo_admin_language'
const TEXTS: Partial<Record<AdminLanguage, Record<string, string>>> = {}

export function addAdminTexts(language: AdminLanguage, texts: Record<string, string>) {
  TEXTS[language] = texts
}

const isAdmin = (pathname: string) => pathname === '/admin' || pathname.startsWith('/admin/')

export const asAdminLanguage = (value: string | undefined): AdminLanguage => (value === 'ur' ? 'ur' : 'en')

/**
 * The page's language. It can't change while a page is open (picking one reloads it), so it is read where it is needed: from the
 * request on the server, from <html lang> in the browser. Only the admin has a choice; the checkout speaks the customer's.
 */
export const adminLanguage = createIsomorphicFn()
  .server((): AdminLanguage => {
    try {
      return isAdmin(new URL(getRequest().url).pathname) ? asAdminLanguage(getCookie(COOKIE)) : 'en'
    } catch {
      return 'en' // Not inside a request
    }
  })
  .client((): AdminLanguage =>
    isAdmin(window.location.pathname) ? asAdminLanguage(document.documentElement.lang) : 'en',
  )

export const adminDirection = () => languageDirection(adminLanguage())

export function setAdminLanguage(language: AdminLanguage) {
  document.cookie = `${COOKIE}=${language}; path=/; max-age=31536000; samesite=lax`
  window.location.reload()
}

const fill = (text: string, vars?: Record<string, unknown>) =>
  vars ? text.replace(/\{(\w+)\}/g, (whole, name: string) => (name in vars ? String(vars[name] ?? '') : whole)) : text

/** The text in a language: the English it is written in where there is no translation */
export const translate = (language: AdminLanguage, text: string, vars?: Record<string, unknown>) =>
  fill(TEXTS[language]?.[text] ?? text, vars)

/** `tr('Sent to {email}', { email })`. Call it while rendering or in a handler, never at the top of a file. */
export const tr = (text: string, vars?: Record<string, unknown>) => translate(adminLanguage(), text, vars)
