import { describe, expect, it } from 'vitest'
import { NO_VAT_MENTION } from '@cockpit/shared'
import { baseClient, baseTrip } from '../bookings/test-fixtures'
import { baseInvoice } from './test-fixtures'
import { buildInvoiceMailto } from './invoice-send'

describe('buildInvoiceMailto', () => {
  it('prefers the client email over pocEmail, and includes subject + totals in the body', () => {
    const invoice = baseInvoice({
      ref: 'INV1',
      client: baseClient({ company: 'Acme Corp', email: 'billing@acme.com', pocEmail: 'poc@acme.com' }),
      totalHT: '100',
      totalTTC: '110',
    })
    const url = buildInvoiceMailto(invoice)
    expect(url).toMatch(/^mailto:billing@acme\.com\?subject=Invoice%20INV1&body=/)
    const body = decodeURIComponent(url.split('body=')[1])
    expect(body).toContain('Total Net: 100.00 €')
    expect(body).toContain('VAT: 10.00 €')
    expect(body).toContain('Total Gross: 110.00 €')
  })

  it('mentions neither net nor VAT, but the legal mention, when every amount is "No VAT"', () => {
    const trip = baseTrip({ priceEur: '100', noVat: true })
    const invoice = baseInvoice({
      totalHT: '100',
      totalTTC: '100',
      trips: [{ invoiceId: 'invoice-1', tripId: 'trip-1', trip }],
    })
    const body = decodeURIComponent(buildInvoiceMailto(invoice).split('body=')[1])
    expect(body).toContain('Total Gross: 100.00 €')
    expect(body).toContain(NO_VAT_MENTION)
    expect(body).not.toContain('Total Net')
    expect(body).not.toContain('VAT:')
  })

  it('keeps the net / VAT totals on a mixed invoice and adds the legal mention', () => {
    const plain = baseTrip({ ref: 'R1', priceEur: '100' })
    const free = baseTrip({ ref: 'R2', priceEur: '50', noVat: true })
    const invoice = baseInvoice({
      totalHT: '150',
      totalTTC: '160',
      trips: [
        { invoiceId: 'invoice-1', tripId: 'trip-1', trip: plain },
        { invoiceId: 'invoice-1', tripId: 'trip-2', trip: free },
      ],
    })
    const body = decodeURIComponent(buildInvoiceMailto(invoice).split('body=')[1])
    expect(body).toContain('Total Net: 150.00 €')
    expect(body).toContain(NO_VAT_MENTION)
  })

  it('goes to the accounting email when the account has one', () => {
    const invoice = baseInvoice({ client: baseClient({ accountingEmail: 'invoices@acme.com', email: 'desk@acme.com' }) })
    expect(buildInvoiceMailto(invoice)).toMatch(/^mailto:invoices@acme\.com\?/)
  })

  it('falls back to pocEmail when email is unset', () => {
    const invoice = baseInvoice({ client: baseClient({ email: null, pocEmail: 'poc@acme.com' }) })
    expect(buildInvoiceMailto(invoice)).toMatch(/^mailto:poc@acme\.com\?/)
  })
})
