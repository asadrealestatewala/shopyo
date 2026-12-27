// How to pay by transfer, as plain text: for the order email and the customer's account page. The checkout's own page shows the
// same account with buttons to copy it.
import type { PaymentTransfer } from '@shopnex/orders/schema'

export function transferInstructions(transfer: PaymentTransfer, note: string | null, referenceUrl: string) {
  return [
    transfer.bankName && `Bank: ${transfer.bankName}`,
    `Account number: ${transfer.accountNumber}`,
    `Account name: ${transfer.accountName}`,
    note?.trim() && `\n${note.trim()}`,
    `\nAfter you pay, type your transaction ID here: ${referenceUrl}`,
  ]
    .filter(Boolean)
    .join('\n')
}
