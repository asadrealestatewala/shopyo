// How to pay by transfer, as plain text: for the order email and the customer's account page. The checkout's own page shows the
// same account with buttons to copy it.
import type { PaymentTransfer } from '@shopnex/orders/schema'

const WORDS = {
  en: {
    bank: 'Bank',
    number: 'Account number',
    name: 'Account name',
    after: 'After you pay, type your transaction ID here',
  },
  ur: {
    bank: 'بینک',
    number: 'اکاؤنٹ نمبر',
    name: 'اکاؤنٹ کا نام',
    after: 'رقم بھیجنے کے بعد اپنی ٹرانزیکشن آئی ڈی یہاں لکھیں',
  },
}

export function transferInstructions(
  transfer: PaymentTransfer,
  note: string | null,
  referenceUrl: string,
  language?: string | null,
) {
  const urdu = language?.toLowerCase().split('-')[0] === 'ur'
  const t = urdu ? WORDS.ur : WORDS.en
  // Between Urdu words, a number written in groups shows its groups in the wrong order
  const number = urdu ? transfer.accountNumber.replace(/ /g, '') : transfer.accountNumber
  return [
    transfer.bankName && `${t.bank}: ${transfer.bankName}`,
    `${t.number}: ${number}`,
    `${t.name}: ${transfer.accountName}`,
    note?.trim() && `\n${note.trim()}`,
    `\n${t.after}: ${referenceUrl}`,
  ]
    .filter(Boolean)
    .join('\n')
}
