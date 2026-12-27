import { adminLanguage } from './tr'

/** `language`: the seller's by default; screens that are still English pass 'en' */
export function formatDate(date: Date | string, language: string = adminLanguage()) {
  return new Intl.DateTimeFormat(language, { dateStyle: 'medium' }).format(new Date(date))
}

// Order name as shown everywhere (Shopify style): #1001
export function orderName(orderNumber: number) {
  return `#${orderNumber}`
}

export function formatDateTime(date: Date | string, language: string = adminLanguage()) {
  return new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(date))
}
