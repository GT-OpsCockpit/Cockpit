import type { InvoiceEntity } from '@cockpit/shared/api'
import { clientDisplayName, invoiceRecipient, NO_VAT_MENTION } from '@cockpit/shared'
import { allNoVatLines, hasNoVatLines, invoiceLineRows, round2 } from './invoice-calc'

/**
 * Opens a mailto: draft to the client's accounting (else main) email — no real email is sent by
 * the app itself, same as the legacy's sendInvoice (invoicing.html:598-610).
 */
export function buildInvoiceMailto(invoice: InvoiceEntity): string {
  const to = invoiceRecipient(invoice.client)
  const subject = encodeURIComponent(`Invoice ${invoice.ref}`)
  const totalHT = Number(invoice.totalHT)
  const totalTTC = Number(invoice.totalTTC)
  const vat = round2(totalTTC - totalHT)
  const period = `${invoice.periodStart?.slice(0, 10) ?? '…'} to ${invoice.periodEnd?.slice(0, 10) ?? '…'}`
  const rows = invoiceLineRows(invoice)
  // Every amount final: no net / VAT is mentioned, only the total and the legal mention.
  const totals = allNoVatLines(rows)
    ? `Total Gross: ${totalTTC.toFixed(2)} €\n\n${NO_VAT_MENTION}`
    : `Total Net: ${totalHT.toFixed(2)} €\nVAT: ${vat.toFixed(2)} €\nTotal Gross: ${totalTTC.toFixed(2)} €` +
      (hasNoVatLines(rows) ? `\n\nLines without net / VAT: ${NO_VAT_MENTION}` : '')
  const body = encodeURIComponent(
    `Please find attached invoice ${invoice.ref} for ${clientDisplayName(invoice.client)}, period ${period}.\n\n` + totals,
  )
  return `mailto:${to}?subject=${subject}&body=${body}`
}
