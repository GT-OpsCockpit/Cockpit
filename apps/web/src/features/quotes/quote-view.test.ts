import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { QuoteEntity } from '@cockpit/shared/api'
import { billingLines, NO_VAT_MENTION } from '@cockpit/shared'
import { baseClient, baseExtra, baseTrip } from '../bookings/test-fixtures'
import { quotableView } from '../bookings/trip-views'
import { buildQuoteMailto } from './quote-send'
import { bookingCount, defaultQuoteFilters, defaultValidUntil, isExpired } from './quote-view'

// docs/feature-requests/quote-page.md
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  // Already the 23rd in Paris, still the 22nd in UTC.
  vi.setSystemTime(new Date('2026-12-22T23:30:00Z'))
})
afterEach(() => vi.useRealTimers())

const quote = (overrides: Partial<QuoteEntity> = {}): QuoteEntity => ({
  id: 'quote-1',
  ref: 'Q1',
  clientId: 'client-1',
  client: baseClient({ pocEmail: 'desk@example.test' }),
  refPo: null,
  netOnly: false,
  validUntil: '2027-01-21T00:00:00.000Z',
  totalHT: '100',
  totalTTC: '110',
  lines: billingLines([baseTrip({ priceEur: '100', extras: [baseExtra()] })]),
  createdAt: '2026-12-22T10:00:00.000Z',
  ...overrides,
})

describe('the Quote page', () => {
  it('opens on the bookings from today in Paris, every account type included', () => {
    expect(quotableView(defaultQuoteFilters())).toEqual({
      from: '2026-12-23T00:00:00.000+01:00',
      category: 'all',
      quotable: true,
    })
    expect(quotableView({ clientRef: 'CE1', dateStart: '', dateEnd: '' })).toEqual({
      period: 'all',
      category: 'all',
      quotable: true,
      clientRef: 'CE1',
    })
  })

  it('makes a quote hold 30 days, its last day included', () => {
    expect(defaultValidUntil()).toBe('2027-01-22')
    expect(isExpired(quote({ validUntil: '2026-12-23T00:00:00.000Z' }))).toBe(false)
    expect(isExpired(quote({ validUntil: '2026-12-22T00:00:00.000Z' }))).toBe(true)
  })

  it('counts bookings, not lines', () => {
    expect(quote().lines).toHaveLength(2)
    expect(bookingCount(quote())).toBe(1)
  })
})

describe('buildQuoteMailto', () => {
  it('drafts the email with the validity and the totals', () => {
    const mail = decodeURIComponent(buildQuoteMailto(quote()))
    expect(mail).toMatch(/^mailto:desk@example\.test\?subject=Quote Q1&body=/)
    expect(mail).toContain('valid until 21 Jan 2027.')
    expect(mail).toContain('Total Net: 100.00 €\nVAT: 10.00 €\nTotal Gross: 110.00 €')
  })

  it('gives net amounts only for a quote in net prices, and says so', () => {
    const lines = billingLines([baseTrip({ priceEur: '100', extras: [] }), baseTrip({ priceEur: '50', noVat: true, extras: [] })])
    const mail = decodeURIComponent(buildQuoteMailto(quote({ lines, netOnly: true, totalHT: '150', totalTTC: '160' })))
    expect(mail).toContain('Total Net: 150.00 €')
    expect(mail).not.toContain('Total Gross')
    expect(mail).toContain('Prices excluding VAT.')
    expect(mail).toContain(`Lines without VAT: ${NO_VAT_MENTION}`)
  })

  it('mentions no net or VAT when no line has any', () => {
    const lines = billingLines([baseTrip({ priceEur: '100', noVat: true, extras: [] })])
    const mail = decodeURIComponent(buildQuoteMailto(quote({ lines, totalTTC: '100' })))
    expect(mail).not.toContain('Total Net')
    expect(mail).toContain(NO_VAT_MENTION)
  })
})
