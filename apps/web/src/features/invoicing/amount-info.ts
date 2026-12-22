import { billedAmount, extrasTotal, invoiceAmounts, isOutsideFrance, isVatExempt } from '@cockpit/shared'
import type { TripEntity } from '@cockpit/shared/api'

/** What a booking will be invoiced at, with the VAT rule it follows (hourly rate × hours for an ASD). */
export function amountInfo(trip: TripEntity): { main: string; rule: string } {
  const amount = billedAmount({ rate: trip.priceEur != null ? Number(trip.priceEur) : null, hours: trip.hours, service: trip.service })
  if (amount == null) return { main: '–', rule: '' }
  const exempt = isVatExempt(trip)
  const { net, gross } = invoiceAmounts(amount, { noVat: exempt, priceExVat: trip.priceExVat })
  // The VIP Meet & Greet is billed on its own line, with its own VAT.
  const vipRate = Number(trip.vipVatRate ?? 0)
  const vip = trip.vipPriceEur
    ? invoiceAmounts(Number(trip.vipPriceEur), { noVat: vipRate === 0, priceExVat: !trip.vipPriceIncVat }, vipRate)
    : null
  const vipNote = vip ? ` · + VIP M&G ${vip.gross.toFixed(2)} € gross (own line)` : ''
  const count = trip.extras.length
  const extrasNote = count ? ` · + ${count} extra${count === 1 ? '' : 's'} ${extrasTotal(trip.extras).gross.toFixed(2)} € gross (own line${count === 1 ? '' : 's'})` : ''
  if (exempt) {
    return {
      main: `${gross.toFixed(2)} €`,
      rule: `${isOutsideFrance(trip.countryCode) ? 'No VAT (outside France)' : 'No VAT'}${vipNote}${extrasNote}`,
    }
  }
  return {
    main: `${net.toFixed(2)} € net`,
    rule: `${gross.toFixed(2)} € gross · ${trip.priceExVat ? 'entered excl. VAT' : 'entered incl. VAT'}${vipNote}${extrasNote}`,
  }
}
