import { describe, expect, it } from 'vitest'
import type { InvoiceEntity } from '@cockpit/shared/api'
import { TripEntityService } from '@cockpit/shared/api'
import { baseExtra, baseTrip } from '../bookings/test-fixtures'
import { baseInvoice } from './test-fixtures'
import { allNoVatLines, hasNoVatLines, invoiceEventNames, invoiceLineRows, round2 } from './invoice-calc'

describe('round2', () => {
  it('rounds to 2 decimals', () => {
    expect(round2(10.005)).toBe(10.01)
    expect(round2(10)).toBe(10)
  })
})

describe('invoiceLineRows', () => {
  it('computes net/vat/gross per trip using the invoice’s own vatRate, sorted by pickup', () => {
    // Older bookings: their price is VAT-included.
    const t1 = baseTrip({ ref: 'R1', priceEur: '100', priceExVat: false, pickupAt: '2026-06-02T10:00:00.000Z' })
    const t2 = baseTrip({ ref: 'R2', priceEur: '50.5', priceExVat: false, pickupAt: '2026-06-01T10:00:00.000Z' })
    const invoice = baseInvoice({
      vatRate: '0.10',
      trips: [
        { invoiceId: 'invoice-1', tripId: 'trip-1', trip: t1 },
        { invoiceId: 'invoice-1', tripId: 'trip-2', trip: t2 },
      ],
    })

    const rows = invoiceLineRows(invoice)
    expect(rows.map((r) => r.ref)).toEqual(['R2', 'R1']) // sorted chronologically

    const r1 = rows.find((r) => r.ref === 'R1')!
    // 100 € retail includes the 10% VAT: 90.91 net + 9.09 VAT.
    expect(r1.net).toBe(90.91)
    expect(r1.vat).toBe(9.09)
    expect(r1.gross).toBe(100)
  })

  it('details a transfer at quantity 1 and an ASD at its hourly rate times the hours', () => {
    const transfer = baseTrip({ ref: 'R1', priceEur: '120', priceExVat: false, service: TripEntityService.TSF })
    const asd = baseTrip({ ref: 'R2', priceEur: '250', priceExVat: false, hours: 4, service: TripEntityService.ASD })
    const invoice = baseInvoice({
      trips: [
        { invoiceId: 'invoice-1', tripId: 'trip-1', trip: transfer },
        { invoiceId: 'invoice-1', tripId: 'trip-2', trip: asd },
      ],
    })
    const rows = invoiceLineRows(invoice)
    expect(rows.find((r) => r.ref === 'R1')).toMatchObject({ unitPrice: 109.09, quantity: 1, net: 109.09 })
    expect(rows.find((r) => r.ref === 'R2')).toMatchObject({ unitPrice: 227.27, quantity: 4, net: 909.09 })
  })

  it('takes a price entered excluding VAT as the net and adds the VAT on top', () => {
    const trip = baseTrip({ ref: 'R1', priceEur: '100', priceExVat: true })
    const asd = baseTrip({ ref: 'R2', priceEur: '250', hours: 4, priceExVat: true, service: TripEntityService.ASD })
    const invoice = baseInvoice({
      trips: [
        { invoiceId: 'invoice-1', tripId: 'trip-1', trip },
        { invoiceId: 'invoice-1', tripId: 'trip-2', trip: asd },
      ],
    })
    const rows = invoiceLineRows(invoice)
    expect(rows.find((r) => r.ref === 'R1')).toMatchObject({ unitPrice: 100, net: 100, vat: 10, gross: 110, noVat: false })
    expect(rows.find((r) => r.ref === 'R2')).toMatchObject({ unitPrice: 250, quantity: 4, net: 1000, vat: 100, gross: 1100 })
  })

  it('bills a "No VAT" amount as it is, with no VAT', () => {
    const trip = baseTrip({ ref: 'R1', priceEur: '100', priceExVat: true, noVat: true })
    const invoice = baseInvoice({ trips: [{ invoiceId: 'invoice-1', tripId: 'trip-1', trip }] })
    const rows = invoiceLineRows(invoice)
    expect(rows[0]).toMatchObject({ net: 100, vat: 0, gross: 100, noVat: true })
    expect(allNoVatLines(rows)).toBe(true)
    expect(hasNoVatLines(rows)).toBe(true)
  })

  it('bills a booking outside France with no VAT, without anything ticked', () => {
    const abroad = baseTrip({ ref: 'R1', priceEur: '100', countryCode: 'IT', noVat: false })
    const monaco = baseTrip({ ref: 'R2', priceEur: '100', countryCode: 'MC', noVat: false })
    const invoice = baseInvoice({
      trips: [
        { invoiceId: 'invoice-1', tripId: 'trip-1', trip: abroad },
        { invoiceId: 'invoice-1', tripId: 'trip-2', trip: monaco },
      ],
    })
    const rows = invoiceLineRows(invoice)
    expect(rows.find((r) => r.ref === 'R1')).toMatchObject({ net: 100, vat: 0, gross: 100, noVat: true })
    expect(rows.find((r) => r.ref === 'R2')).toMatchObject({ net: 100, vat: 10, gross: 110, noVat: false })
  })

  it('tells an all-"No VAT" invoice from a mixed one', () => {
    const plain = baseTrip({ ref: 'R1', priceEur: '100' })
    const free = baseTrip({ ref: 'R2', priceEur: '100', noVat: true })
    const invoice = baseInvoice({
      trips: [
        { invoiceId: 'invoice-1', tripId: 'trip-1', trip: plain },
        { invoiceId: 'invoice-1', tripId: 'trip-2', trip: free },
      ],
    })
    const rows = invoiceLineRows(invoice)
    expect(hasNoVatLines(rows)).toBe(true)
    expect(allNoVatLines(rows)).toBe(false)
  })

  it('treats a null priceEur as 0', () => {
    const trip = baseTrip({ ref: 'R1', priceEur: null })
    const invoice = baseInvoice({ trips: [{ invoiceId: 'invoice-1', tripId: 'trip-1', trip }] })
    const [row] = invoiceLineRows(invoice)
    expect(row).toMatchObject({ net: 0, vat: 0, gross: 0 })
  })

  // An invoice is immutable, so it carries the vehicle type it was billed with.
  // Resolving the name against GET /meta instead — which lists active types
  // only — blanked this column on every invoice already issued with a type
  // retired since.
  it('names Category from the type carried on the billed trip, falling back to a dash', () => {
    const withType = baseTrip({
      ref: 'R1',
      vehicleTypeId: 'type-1',
      vehicleType: { id: 'type-1', ref: 'V1', name: 'Business', maxPax: 3, active: false, createdAt: '2026-01-01T00:00:00.000Z' },
    })
    const withoutType = baseTrip({ ref: 'R2', vehicleTypeId: null, vehicleType: null })
    const invoice = baseInvoice({
      trips: [
        { invoiceId: 'invoice-1', tripId: 'trip-1', trip: withType },
        { invoiceId: 'invoice-1', tripId: 'trip-2', trip: withoutType },
      ],
    })
    const rows = invoiceLineRows(invoice)
    expect(rows.find((r) => r.ref === 'R1')?.category).toBe('Business')
    expect(rows.find((r) => r.ref === 'R2')?.category).toBe('—')
  })
})

describe('invoiceLineRows — VIP Meet & Greet line', () => {
  const withVip = (patch: Record<string, unknown>) => {
    const trip = baseTrip({ ref: 'R-1', priceEur: '100', priceExVat: true, noVat: false, countryCode: 'FR', ...patch })
    return invoiceLineRows(baseInvoice({ vatRate: '0.10', trips: [{ invoiceId: 'invoice-1', tripId: 'trip-1', trip }] }))
  }

  it('adds no line without a VIP service', () => {
    expect(withVip({ vipPriceEur: null })).toHaveLength(1)
  })

  it('adds a line billed at 20 % VAT in France, excl. VAT', () => {
    const rows = withVip({ vipPriceEur: '125', vipVatRate: '0.2', vipPriceIncVat: false })
    expect(rows).toHaveLength(2)
    expect(rows[1]).toMatchObject({ category: 'VIP Meet & Greet', net: 125, vat: 25, gross: 150, noVat: false })
  })

  it('takes the VAT out of an amount quoted incl. VAT', () => {
    const rows = withVip({ vipPriceEur: '120', vipVatRate: '0.2', vipPriceIncVat: true })
    expect(rows[1]).toMatchObject({ net: 100, vat: 20, gross: 120 })
  })

  it('has no VAT outside France', () => {
    const rows = withVip({ vipPriceEur: '125', vipVatRate: '0' })
    expect(rows[1]).toMatchObject({ net: 125, vat: 0, gross: 125, noVat: true })
  })
})

// docs/feature-requests/booking-extras.md
describe('invoiceLineRows — extras', () => {
  const rowsOf = (over: Parameters<typeof baseTrip>[0]) =>
    invoiceLineRows(baseInvoice({ trips: [{ invoiceId: 'invoice-1', tripId: 'trip-1', trip: baseTrip({ priceEur: '150', ...over }) }] }))

  it('gives each extra its own line under the booking, named by its description', () => {
    const rows = rowsOf({ ref: 'R1', extras: [baseExtra(), baseExtra({ description: 'Child seat', quantity: '1', unitPriceEur: '24', incVat: true, vatRate: '0.2' })] })
    expect(rows).toHaveLength(3)
    expect(rows[1]).toMatchObject({ ref: 'R1', category: 'Waiting time', unitPrice: 50, quantity: 2, net: 100, vat: 10, gross: 110, noVat: false })
    expect(rows[2]).toMatchObject({ category: 'Child seat', unitPrice: 20, quantity: 1, net: 20, vat: 4, gross: 24 })
  })

  it('bills an extra without VAT as it is, at its price per unit', () => {
    expect(rowsOf({ extras: [baseExtra({ vatRate: '0' })] })[1]).toMatchObject({ unitPrice: 50, quantity: 2, vat: 0, gross: 100, noVat: true })
  })
})

// docs/feature-requests/event-sticker.md
it('names the sticker beside the passenger, on every line of the booking', () => {
  const rowsOf = (sticker: string | null) =>
    invoiceLineRows(baseInvoice({ trips: [{ invoiceId: 'invoice-1', tripId: 'trip-1', trip: baseTrip({ priceEur: '150', sticker, extras: [baseExtra()] }) }] })).map((r) => r.passenger)
  expect(rowsOf('A12')).toEqual(['Jane Doe – Sticker A12', 'Jane Doe – Sticker A12'])
  expect(rowsOf(null)).toEqual(['Jane Doe', 'Jane Doe'])
})

describe('invoiceEventNames', () => {
  const invoiceOf = (names: (string | null)[]) =>
    ({ trips: names.map((name) => ({ trip: { event: name && { name } } })) }) as unknown as InvoiceEntity

  it('names each event once, and none for ordinary bookings', () => {
    expect(invoiceEventNames(invoiceOf(['Gala', 'Gala', null, 'Regatta']))).toBe('Gala, Regatta')
    expect(invoiceEventNames(invoiceOf([null]))).toBe('')
  })
})
