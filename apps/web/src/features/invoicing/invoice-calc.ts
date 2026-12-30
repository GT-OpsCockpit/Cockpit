import { billingLines, type BillingLine } from '@cockpit/shared'
import type { InvoiceEntity } from '@cockpit/shared/api'

export function round2(n: number): number {
  return Math.round(n * 100) / 100
}

/** Whether any / every line of an invoice or a quote is a "No VAT" one. */
export const hasNoVatLines = (rows: BillingLine[]) => rows.some((r) => r.noVat)
export const allNoVatLines = (rows: BillingLine[]) => rows.length > 0 && rows.every((r) => r.noVat)

/** Under a quote in net prices. */
export const NET_PRICES_MENTION = 'Prices excluding VAT. French VAT is added to the lines that show a rate.'

/** The VAT rate of a line, as printed: "10%", or "None". */
export const vatRateLabel = (row: BillingLine) => (row.noVat ? 'None' : `${Math.round((row.vat / row.net) * 100) || 0}%`)

/**
 * Per-line Net/VAT/Gross for the PDF/Excel detail table — distinct from the
 * invoice-level totalHT/totalTTC already on the record. VAT uses the
 * invoice's own persisted `vatRate` rather than a hardcoded 10% (the legacy
 * hardcoded 0.1 client-side too, but the backend already generalized this —
 * see InvoicesService.create). Mirrors invoiceDetailRows (invoicing.html:465-479).
 *
 * The "Category" column reads the vehicle type carried on the billed trip.
 * It used to be resolved against the caller's GET /meta, which lists *active*
 * types only — so retiring a type blanked that column on every invoice already
 * issued with it. An invoice is immutable; it names what it was billed with.
 */
export function invoiceLineRows(invoice: InvoiceEntity): BillingLine[] {
  return billingLines(
    invoice.trips.map(({ trip }) => trip),
    Number(invoice.vatRate),
  )
}

/** The events an invoice's bookings belong to, each named once; empty for ordinary bookings. */
export function invoiceEventNames(invoice: InvoiceEntity): string {
  return [...new Set(invoice.trips.flatMap(({ trip }) => (trip.event ? [trip.event.name] : [])))].join(', ')
}
