// WhatsApp chat links (https://wa.me): they open a chat with a message already written, and the person presses send.
// Free, and no WhatsApp account is connected. The number in a link is the full international one, digits only.

const PAKISTAN = '92'
// What follows 92: mobiles are 3 and nine more digits, landlines shorter
const PAKISTAN_NATIONAL = /^(3\d{9}|[124-9]\d{7,9})$/

/**
 * A phone number as people type it → the digits WhatsApp needs, or null when it can't be told. A number without a
 * country code is read as Pakistani ("0300 1234567" → "923001234567"), unless `countryCode` (ISO, e.g. the delivery
 * address's) says it is from somewhere else: then only one starting with + or 00 is clear enough.
 */
export function whatsappNumber(typed: string | null | undefined, countryCode = 'PK'): string | null {
  const text = (typed ?? '').trim()
  // Only what people put between digits; letters mean it isn't (just) a number
  if (!/^\+?[\d\s().\-/]+$/.test(text)) return null
  let digits = text.replace(/\D/g, '')
  const international = text.startsWith('+') || digits.startsWith('00')
  if (digits.startsWith('00')) digits = digits.slice(2)

  if (international ? digits.startsWith(PAKISTAN) : countryCode === 'PK') {
    // "+92 0300…" is a common slip: the 0 doesn't belong after the country code
    const national = (digits.startsWith(PAKISTAN) && digits.length > 10 ? digits.slice(2) : digits).replace(/^0/, '')
    return PAKISTAN_NATIONAL.test(national) ? PAKISTAN + national : null
  }
  return international && /^[1-9]\d{7,14}$/.test(digits) ? digits : null
}

/** A chat with `number` (from whatsappNumber) with `text` written; without a number WhatsApp asks who to send it to */
export function whatsappLink(number: string | null, text: string) {
  return `https://wa.me/${number ?? ''}?text=${encodeURIComponent(text)}`
}

/** "+92 300 1234567": a stored number the way people read it */
export function displayWhatsappNumber(number: string) {
  const mobile = /^92(3\d{2})(\d{7})$/.exec(number)
  return mobile ? `+92 ${mobile[1]} ${mobile[2]}` : `+${number}`
}
