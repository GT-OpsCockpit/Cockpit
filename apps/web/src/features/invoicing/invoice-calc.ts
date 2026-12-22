import { asdTotal, billedAmount, extraAmounts, invoiceAmounts, isVatExempt } from '@cockpit/shared'
import type { InvoiceEntity } from '@cockpit/shared/api'
import { pickupLocalInstant } from '../bookings/trip-display'

export function round2(n: number): number {
  return Math.round(n * 100) / 100
}

export interface InvoiceLineRow {
  ref: string
  date: string
  time: string
  passenger: string
  pickup: string
  dropoff: string
  category: string
  /** Price of one unit: the hourly rate for an ASD, the flat price otherwise. */
  unitPrice: number
  /** Hours for an ASD, 1 for a transfer. */
  quantity: number
  net: number
  vat: number
  gross: number
  /** The amount is final (CGI art. 259 A, 4°): no net / VAT is shown for it. */
  noVat: boolean
}

/** Whether any / every line of an invoice is a "No VAT" one. */
export const hasNoVatLines = (rows: InvoiceLineRow[]) => rows.some((r) => r.noVat)
export const allNoVatLines = (rows: InvoiceLineRow[]) => rows.length > 0 && rows.every((r) => r.noVat)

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
export function invoiceLineRows(invoice: InvoiceEntity): InvoiceLineRow[] {
  const vatRate = Number(invoice.vatRate)

  return invoice.trips
    .map(({ trip }) => trip)
    .sort((a, b) => a.pickupAt.localeCompare(b.pickupAt))
    .flatMap((trip) => {
      const rate = trip.priceEur != null ? Number(trip.priceEur) : null
      // A price entered excluding VAT is the net itself; an older one is
      // VAT-included and shown without its VAT; a booking with no VAT (ticked, or outside France) is final.
      const exempt = isVatExempt(trip)
      const flags = { noVat: exempt, priceExVat: trip.priceExVat }
      const { net, vat, gross } = invoiceAmounts(
        billedAmount({ rate, hours: trip.hours, service: trip.service }) ?? 0,
        flags,
        vatRate,
      )
      const unitPrice = invoiceAmounts(rate ?? 0, flags, vatRate).net
      // An ASD without hours is billed at its bare rate, so its quantity is 1 too.
      const quantity = asdTotal({ rate, hours: trip.hours, service: trip.service }) != null ? Number(trip.hours) : 1
      const local = pickupLocalInstant(trip)
      const row: InvoiceLineRow = {
        ref: trip.ref,
        date: local.toISODate() ?? '',
        time: local.toFormat('HH:mm'),
        // An agency matches the line with the car (docs/feature-requests/event-sticker.md).
        passenger: trip.sticker ? `${trip.passengerName} – Sticker ${trip.sticker}` : trip.passengerName,
        pickup: trip.pickupLocation,
        dropoff: trip.dropoffLocation ?? '',
        category: trip.vehicleType?.name || '—',
        unitPrice,
        quantity,
        net,
        vat,
        gross,
        noVat: exempt,
      }
      // A VIP Meet & Greet is its own line, with its own VAT (20 % in France, none elsewhere).
      const vip = vipLineRow(trip, row)
      // So is each extra, named by its description (docs/feature-requests/booking-extras.md).
      const extras = trip.extras.map((extra): InvoiceLineRow => {
        const { unitNet, ...amounts } = extraAmounts(extra)
        return {
          ...row,
          ...amounts,
          category: extra.description,
          unitPrice: unitNet,
          quantity: Number(extra.quantity),
          noVat: Number(extra.vatRate) === 0,
        }
      })
      return [row, ...(vip ? [vip] : []), ...extras]
    })
}

/** The "VIP Meet & Greet" line that follows a booking's own line, or null when none was booked. */
function vipLineRow(trip: InvoiceEntity['trips'][number]['trip'], base: InvoiceLineRow): InvoiceLineRow | null {
  if (!trip.vipPriceEur) return null
  const vatRate = Number(trip.vipVatRate ?? 0)
  const noVat = vatRate === 0
  const { net, vat, gross } = invoiceAmounts(
    Number(trip.vipPriceEur),
    { noVat, priceExVat: !trip.vipPriceIncVat },
    vatRate,
  )
  return { ...base, category: 'VIP Meet & Greet', unitPrice: net, quantity: 1, net, vat, gross, noVat }
}
