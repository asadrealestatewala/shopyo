// The API answers in English, for every app that uses it. The admin shows what a seller can run into in their own language: the key is
// the API's sentence, with {names} where it fills something in.
import { adminLanguage, tr, type AdminLanguage } from './tr'

type Pattern = { match: RegExp; names: string[]; text: string }
const EXACT: Partial<Record<AdminLanguage, Record<string, string>>> = {}
const PATTERNS: Partial<Record<AdminLanguage, Pattern[]>> = {}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export function addServerErrors(language: AdminLanguage, texts: Record<string, string>) {
  EXACT[language] = texts
  PATTERNS[language] = Object.entries(texts)
    .filter(([english]) => english.includes('{'))
    .map(([english, text]) => {
      const pieces = english.split(/\{(\w+)\}/)
      return {
        match: new RegExp(`^${pieces.map((piece, i) => (i % 2 ? '(.+?)' : escape(piece))).join('')}$`, 's'),
        names: pieces.filter((_, i) => i % 2),
        text,
      }
    })
}

export function translateError(language: AdminLanguage, message: string): string {
  const exact = EXACT[language]?.[message]
  if (exact) return exact
  for (const { match, names, text } of PATTERNS[language] ?? []) {
    const found = match.exec(message)
    if (found) return text.replace(/\{(\w+)\}/g, (_, name: string) => found[names.indexOf(name) + 1] ?? '')
  }
  return message
}

/** An error message in the person's language; one we have no words for stays as the API wrote it */
export const trError = (message: string) => tr(translateError(adminLanguage(), message))
