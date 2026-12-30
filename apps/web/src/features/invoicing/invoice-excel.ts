import type { InvoiceEntity, TripEntity } from '@cockpit/shared/api'
import { billedAmount, extrasTotal, invoiceAmounts, isVatExempt, clientDisplayName, driverLabel, partnerTotal, NO_VAT_MENTION } from '@cockpit/shared'
import { currentStatus, statusLabel } from '../bookings/trip-status'
import { pickupLocalInstant } from '../bookings/trip-display'
import { allNoVatLines, hasNoVatLines, invoiceEventNames, invoiceLineRows, round2 } from './invoice-calc'

/** Strips anything but word chars/dashes so a free-text label is safe as part of a filename. */
function slug(text: string): string {
  return text.replace(/[^\w-]+/g, '_')
}

function sortedByPickup(trips: TripEntity[]): TripEntity[] {
  return trips.slice().sort((a, b) => a.pickupAt.localeCompare(b.pickupAt))
}

/** A booking's net of VAT, its extras included — a price entered excluding VAT as it is, an older VAT-included one without its VAT; ASD as hourly rate × hours. */
function retailNetOf(t: TripEntity): number | '' {
  const amount = billedAmount({ rate: t.priceEur != null ? Number(t.priceEur) : null, hours: t.hours, service: t.service })
  if (amount == null) return ''
  return round2(invoiceAmounts(amount, { noVat: isVatExempt(t), priceExVat: t.priceExVat }).net + extrasTotal(t.extras).net)
}

/** Generic trip export shared by the Customer tab's Pending export — mirrors tripsToExcelRows (invoicing.html:625-648). */
export function tripsExcelRows(trips: TripEntity[]) {
  return sortedByPickup(trips).map((t) => {
    const local = pickupLocalInstant(t)
    return {
      Ref: t.ref,
      Date: local.toISODate() ?? '',
      Time: local.toFormat('HH:mm'),
      Client: clientDisplayName(t.client),
      Passenger: t.passengerName,
      Pickup: t.pickupLocation,
      Dropoff: t.dropoffLocation ?? '',
      Vehicle: t.vehicleType?.name ?? '',
      'Reg Nbr': t.fleetVehicle?.regNbr ?? '',
      'Driver / Partner': (t.driver && driverLabel(t.driver)) || (t.partner && driverLabel(t.partner)) || '',
      'Sub-C': t.subContractor ? 'Yes' : 'No',
      'Retail net (€)': retailNetOf(t),
      Status: exportedStatus(t),
    }
  })
}

/**
 * The status as a spreadsheet should carry it. On screen a booking with no
 * step yet reads "Send ?" — a prompt to the dispatcher, not a state — and the
 * legacy left that cell empty in the export for the same reason
 * (STEP_LABELS[currentStatus(t)], invoicing.html:646). These files go to the
 * customer and to partners.
 */
function exportedStatus(trip: TripEntity): string {
  const status = currentStatus(trip)
  return status ? statusLabel(status) : ''
}

/** Partner log export — same shape, Partner + Partner rate instead of the generic Driver/Partner + Sub-C columns (invoicing.html:770-783). */
export function partnerTripsExcelRows(trips: TripEntity[]) {
  return sortedByPickup(trips).map((t) => {
    const local = pickupLocalInstant(t)
    return {
      Ref: t.ref,
      Date: local.toISODate() ?? '',
      Time: local.toFormat('HH:mm'),
      Client: clientDisplayName(t.client),
      Passenger: t.passengerName,
      Pickup: t.pickupLocation,
      Dropoff: t.dropoffLocation ?? '',
      Vehicle: t.vehicleType?.name ?? '',
      'Reg Nbr': t.fleetVehicle?.regNbr ?? '',
      Partner: (t.partner && driverLabel(t.partner)) || '',
      // The payouts of the extras are part of what the partner is paid.
      'Partner rate (€)':
        partnerTotal({
          rate: t.partnerRateEur != null ? Number(t.partnerRateEur) : null,
          hours: t.hours,
          service: t.service,
          incVat: t.partnerRateIncVat,
          extras: t.extras,
        }) ?? '',
      Status: exportedStatus(t),
    }
  })
}

/** Invoiced panel's own export — the invoice lines themselves, not the underlying trips (invoicing.html:669-691). */
export function invoicesExcelRows(invoices: InvoiceEntity[]) {
  return invoices
    .slice()
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((inv) => {
      const totalHT = Number(inv.totalHT)
      const totalTTC = Number(inv.totalTTC)
      return {
        'Period start': inv.periodStart?.slice(0, 10) ?? '',
        'Period end': inv.periodEnd?.slice(0, 10) ?? '',
        Customer: clientDisplayName(inv.client),
        'Booking nbr': inv.trips.length,
        'Ref/PO': inv.refPo ?? '',
        Event: invoiceEventNames(inv) || 'No',
        Created: inv.createdAt.slice(0, 10),
        'Total Net (€)': totalHT,
        'VAT (€)': round2(totalTTC - totalHT),
        'Total Gross (€)': totalTTC,
        'Invoice Ref': inv.ref,
      }
    })
}

// `xlsx` is dynamically imported — it's only needed once a user actually
// clicks a download button, not on every page load.
async function downloadRows(rows: Record<string, unknown>[], sheetName: string, filename: string): Promise<void> {
  const { utils, writeFile } = await import('xlsx')
  const ws = utils.json_to_sheet(rows)
  const wb = utils.book_new()
  utils.book_append_sheet(wb, ws, sheetName)
  writeFile(wb, filename)
}

export async function downloadCustomerPendingExcel(trips: TripEntity[], targetLabel: string, dateStart: string, dateEnd: string): Promise<void> {
  if (!trips.length) return
  await downloadRows(
    tripsExcelRows(trips),
    'Trips',
    `Invoicing_Customer_Pending_${slug(targetLabel)}_${dateStart || 'start'}_${dateEnd || 'end'}.xlsx`,
  )
}

export async function downloadInvoicesExcel(invoices: InvoiceEntity[], dateStart: string, dateEnd: string): Promise<void> {
  if (!invoices.length) return
  await downloadRows(invoicesExcelRows(invoices), 'Invoices', `Invoicing_Invoiced_${dateStart || 'start'}_${dateEnd || 'end'}.xlsx`)
}

export async function downloadPartnerExcel(trips: TripEntity[], targetLabel: string, dateStart: string, dateEnd: string): Promise<void> {
  if (!trips.length) return
  await downloadRows(
    partnerTripsExcelRows(trips),
    'Trips',
    `Invoicing_Partner_${slug(targetLabel)}_${dateStart || 'start'}_${dateEnd || 'end'}.xlsx`,
  )
}

/** Per-invoice detail export (📊 in the Invoiced row) — header block + ride details + totals, mirrors downloadInvoiceExcel (invoicing.html:551-594). */
export async function downloadInvoiceDetailExcel(
  invoice: InvoiceEntity,
  /** The client's country spelled out — an invoice address reads "France", not "FR". */
  countryName: string | null,
): Promise<void> {
  const addressLine = [invoice.client.address, [invoice.client.postalCode, invoice.client.city].filter(Boolean).join(' '), countryName ?? invoice.client.countryCode]
    .filter(Boolean)
    .join(', ')
  const rows = invoiceLineRows(invoice)
  const totalHT = Number(invoice.totalHT)
  const totalTTC = Number(invoice.totalTTC)
  const totalVat = round2(totalTTC - totalHT)

  const noNetColumns = allNoVatLines(rows)
  const header = noNetColumns
    ? ['Ref', 'Date', 'Time', 'Passenger', 'Pickup', 'Dropoff', 'Category', 'Unit price (€)', 'Qty', 'Gross (€)']
    : ['Ref', 'Date', 'Time', 'Passenger', 'Pickup', 'Dropoff', 'Category', 'Unit price (€)', 'Qty', 'Net (€)', 'VAT (€)', 'Gross (€)']
  const lineCells = (r: (typeof rows)[number]): (string | number)[] => {
    const start = [r.ref, r.date, r.time, r.passenger, r.pickup, r.dropoff, r.category]
    if (noNetColumns) return [...start, r.unitPrice, r.quantity, r.gross]
    return [...start, r.unitPrice, r.quantity, r.noVat ? '' : r.net, r.noVat ? '' : r.vat, r.gross]
  }
  const totalsBlock: (string | number)[][] = noNetColumns
    ? [['Total Gross', '', '', '', '', '', '', '', '', totalTTC], [], [NO_VAT_MENTION]]
    : [
        ['Total Net', '', '', '', '', '', '', '', '', totalHT],
        ['VAT', '', '', '', '', '', '', '', '', totalVat],
        ['Total Gross', '', '', '', '', '', '', '', '', totalTTC],
        ...(hasNoVatLines(rows) ? [[], [`Lines without net / VAT: ${NO_VAT_MENTION}`]] : []),
      ]
  const aoa: (string | number)[][] = [
    ['Customer', clientDisplayName(invoice.client)],
    ['Address', addressLine],
    [],
    ['Period', `${invoice.periodStart?.slice(0, 10) ?? ''} to ${invoice.periodEnd?.slice(0, 10) ?? ''}`],
    ['Ref/PO', invoice.refPo ?? ''],
    ...(invoiceEventNames(invoice) ? [['Event', invoiceEventNames(invoice)]] : []),
    [],
    header,
    ...rows.map(lineCells),
    [],
    ...totalsBlock,
  ]
  const { utils, writeFile } = await import('xlsx')
  const ws = utils.aoa_to_sheet(aoa)
  const wb = utils.book_new()
  utils.book_append_sheet(wb, ws, 'Invoice')
  writeFile(wb, `Invoice_${invoice.ref}.xlsx`)
}
