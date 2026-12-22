import { describe, expect, it } from 'vitest'
import { baseClient, baseExtra, baseTrip } from '../bookings/test-fixtures'
import { buildBreakdown } from './finance-aggregations'
import type { FinanceFilters } from './finance-filters'

const filters: FinanceFilters = {
  periodPreset: 'custom',
  customFrom: '2026-01-01',
  customTo: '2026-12-31',
  scope: 'all',
  countryCode: null,
  compareYears: 0,
  breakdownBy: 'client',
}

describe('buildBreakdown by client', () => {
  it('labels a company client with its company name', () => {
    const trip = baseTrip({
      pickupAt: '2026-06-01T10:00:00.000Z',
      priceEur: '100',
      client: baseClient({ ref: 'CI1', company: 'Acme Corp' }),
    })
    expect(buildBreakdown([trip], filters)).toEqual([
      { key: 'CI1', label: 'Acme Corp', total: 100, count: 1, share: 1 },
    ])
  })

  it('labels a private client with the contact name', () => {
    const trip = baseTrip({
      pickupAt: '2026-06-01T10:00:00.000Z',
      priceEur: '80',
      client: baseClient({ ref: 'CI2', company: null, contactFirstName: 'Jane', contactLastName: 'Doe' }),
    })
    expect(buildBreakdown([trip], filters)[0].label).toBe('Jane Doe')
  })

  it('falls back to the shared "Account <ref>" name when the client has no name at all', () => {
    const trip = baseTrip({
      pickupAt: '2026-06-01T10:00:00.000Z',
      priceEur: '50',
      client: baseClient({ ref: 'CI3', company: null, contactFirstName: null, contactLastName: null }),
    })
    expect(buildBreakdown([trip], filters)[0].label).toBe('Account CI3')
  })
})

describe('extras (booking-extras.md)', () => {
  it('are revenue, net like the price', () => {
    const trip = baseTrip({ pickupAt: '2026-06-01T10:00:00.000Z', priceEur: '150', extras: [baseExtra()] })
    expect(buildBreakdown([trip], filters)[0].total).toBe(250)
  })
})
