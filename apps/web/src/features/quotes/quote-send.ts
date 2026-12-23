import type { QuoteEntity } from '@cockpit/shared/api'
import { clientDisplayName, invoiceRecipient } from '@cockpit/shared'
import { totalsText } from '../invoicing/invoice-send'
import { quoteDay } from './quote-view'

/** A mailto: draft, like an invoice's — the app sends nothing itself, and the PDF is attached by hand. */
export function buildQuoteMailto(quote: QuoteEntity): string {
  const subject = encodeURIComponent(`Quote ${quote.ref}`)
  const body = encodeURIComponent(
    `Please find attached quote ${quote.ref} for ${clientDisplayName(quote.client)}, valid until ${quoteDay(quote.validUntil)}.\n\n` +
      totalsText(quote.lines, Number(quote.totalHT), Number(quote.totalTTC), quote.netOnly),
  )
  return `mailto:${invoiceRecipient(quote.client)}?subject=${subject}&body=${body}`
}
