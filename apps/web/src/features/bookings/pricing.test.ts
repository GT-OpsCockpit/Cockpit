import { describe, expect, it } from 'vitest'
import { asdTotal, marginPercent, retailCurrency } from '@cockpit/shared'

describe('marginPercent', () => {
  // Net against net: a retail price entered excluding VAT is the net itself.
  it('compares the amounts as they are when the retail price is excl. VAT', () => {
    expect(marginPercent({ priceEur: 200, partnerRateEur: 150, priceExVat: true })).toBeCloseTo(25)
  })

  // Entered incl. VAT: its VAT is stripped first, in France as abroad.
  // 200/1.1 = 181.82, minus 150 → 17.5%.
  it('strips the VAT from a retail price entered incl. VAT', () => {
    expect(marginPercent({ priceEur: 200, partnerRateEur: 150, priceExVat: false })).toBeCloseTo(17.5, 1)
  })

  it('is negative when the partner costs more than the booking earns', () => {
    expect(marginPercent({ priceEur: 100, partnerRateEur: 120, countryCode: 'FR' })).toBeCloseTo(-20)
  })

  it('returns null rather than a misleading 0% when it is not computable', () => {
    expect(marginPercent({ priceEur: undefined, partnerRateEur: 150, countryCode: 'FR' })).toBeNull()
    expect(marginPercent({ priceEur: 200, partnerRateEur: undefined, countryCode: 'FR' })).toBeNull()
    expect(marginPercent({ priceEur: 0, partnerRateEur: 150, countryCode: 'FR' })).toBeNull()
  })
})

describe('asdTotal', () => {
  it('multiplies the hourly rate by the hours for an ASD booking', () => {
    expect(asdTotal({ rate: 80, hours: 6, service: 'ASD' })).toBe(480)
  })

  it('is null for any other service — the field is a flat price there', () => {
    expect(asdTotal({ rate: 80, hours: 6, service: 'TSF' })).toBeNull()
    expect(asdTotal({ rate: 80, hours: 6, service: 'SPEC' })).toBeNull()
  })

  it('is null while the rate or the hours are still missing', () => {
    expect(asdTotal({ rate: undefined, hours: 6, service: 'ASD' })).toBeNull()
    expect(asdTotal({ rate: 80, hours: undefined, service: 'ASD' })).toBeNull()
  })
})

// What we charge is priced in one of four currencies whatever the country's
// own (bookingCurrency, common.js:1193-1201) — distinct from the Partner rate,
// quoted in the currency of the country the job runs in.
describe('retailCurrency', () => {
  it.each([
    ['EUR', 'EUR'],
    ['CHF', 'CHF'],
    ['GBP', 'GBP'],
  ])('quotes a %s country in its own currency', (currency, expected) => {
    expect(retailCurrency(currency)).toBe(expected)
  })

  it.each(['JPY', 'MAD', 'VND', 'usd'])('quotes everywhere else in USD (%s)', (currency) => {
    expect(retailCurrency(currency)).toBe('USD')
  })

  it('says nothing when no country is picked yet', () => {
    expect(retailCurrency(null)).toBeNull()
    expect(retailCurrency('')).toBeNull()
  })
})
