import type { InvoiceEntity } from '@cockpit/shared/api'
import { clientDisplayName, invoiceRecipient, NO_VAT_MENTION, type BillingLine } from '@cockpit/shared'
import { allNoVatLines, hasNoVatLines, invoiceLineRows, NET_PRICES_MENTION, round2 } from './invoice-calc'

/** The totals as an email gives them, of an invoice or a quote. */
export function totalsText(rows: BillingLine[], totalHT: number, totalTTC: number, netOnly = false): string {
  // Every amount final: no net / VAT is mentioned, only the total and the legal mention.
  if (allNoVatLines(rows)) return `Total Gross: ${totalTTC.toFixed(2)} €\n\n${NO_VAT_MENTION}`
  if (netOnly) {
    return (
      `Total Net: ${totalHT.toFixed(2)} €\n\n${NET_PRICES_MENTION}` +
      (hasNoVatLines(rows) ? `\nLines without VAT: ${NO_VAT_MENTION}` : '')
    )
  }
  return (
    `Total Net: ${totalHT.toFixed(2)} €\nVAT: ${round2(totalTTC - totalHT).toFixed(2)} €\nTotal Gross: ${totalTTC.toFixed(2)} €` +
    (hasNoVatLines(rows) ? `\n\nLines without net / VAT: ${NO_VAT_MENTION}` : '')
  )
}

/**
 * Opens a mailto: draft to the client's accounting (else main) email — no real email is sent by
 * the app itself, same as the legacy's sendInvoice (invoicing.html:598-610).
 */
export function buildInvoiceMailto(invoice: InvoiceEntity): string {
  const to = invoiceRecipient(invoice.client)
  const subject = encodeURIComponent(`Invoice ${invoice.ref}`)
  const period = `${invoice.periodStart?.slice(0, 10) ?? '…'} to ${invoice.periodEnd?.slice(0, 10) ?? '…'}`
  const body = encodeURIComponent(
    `Please find attached invoice ${invoice.ref} for ${clientDisplayName(invoice.client)}, period ${period}.\n\n` +
      totalsText(invoiceLineRows(invoice), Number(invoice.totalHT), Number(invoice.totalTTC)),
  )
  return `mailto:${to}?subject=${subject}&body=${body}`
}
