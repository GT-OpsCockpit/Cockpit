import { describe, expect, it } from 'vitest'
import { billedAmount, extraAmounts, extrasTotal, invoiceAmounts, isOutsideFrance, isVatExempt, marginPercent, partnerTotal, retailNet, sameExtras, NO_VAT_MENTION } from './pricing.js'

describe('billedAmount', () => {
  it('multiplies the hourly rate by the hours for an ASD booking', () => {
    expect(billedAmount({ rate: 250, hours: 4, service: 'ASD' })).toBe(1000)
  })

  it('keeps the flat price for any other service, whatever the hours', () => {
    expect(billedAmount({ rate: 120, hours: 4, service: 'TRANSFER' })).toBe(120)
  })

  it('falls back to the rate when an ASD booking has no hours, and is null without a rate', () => {
    expect(billedAmount({ rate: 250, hours: null, service: 'ASD' })).toBe(250)
    expect(billedAmount({ rate: null, hours: 4, service: 'ASD' })).toBeNull()
  })
})

describe('retailNet', () => {
  it('strips the 10% VAT a retail amount includes, to the cent', () => {
    expect(retailNet(110)).toBe(100)
    expect(retailNet(1000)).toBe(909.09)
  })

  it('takes the multiplier of the invoice when it is not the default', () => {
    expect(retailNet(120, 1.2)).toBe(100)
  })
})

describe('invoiceAmounts', () => {
  it('adds the VAT on top of a price entered excluding VAT', () => {
    expect(invoiceAmounts(100, { priceExVat: true })).toEqual({ net: 100, vat: 10, gross: 110 })
  })

  it('strips the VAT from an older, VAT-included price', () => {
    expect(invoiceAmounts(110, { priceExVat: false })).toEqual({ net: 100, vat: 10, gross: 110 })
    expect(invoiceAmounts(1000)).toEqual({ net: 909.09, vat: 90.91, gross: 1000 })
  })

  it('bills a "No VAT" amount as it is, whichever way it was entered', () => {
    expect(invoiceAmounts(100, { noVat: true, priceExVat: true })).toEqual({ net: 100, vat: 0, gross: 100 })
    expect(invoiceAmounts(100, { noVat: true, priceExVat: false })).toEqual({ net: 100, vat: 0, gross: 100 })
  })

  it('uses the invoice’s own VAT rate', () => {
    expect(invoiceAmounts(100, { priceExVat: true }, 0.2)).toEqual({ net: 100, vat: 20, gross: 120 })
  })
})

describe('marginPercent, between net amounts', () => {
  it('compares the net retail price with the net partner rate', () => {
    expect(marginPercent({ priceEur: 200, partnerRateEur: 150, priceExVat: true })).toBeCloseTo(25)
  })

  it('strips the VAT from a retail price entered incl. VAT, in France as abroad', () => {
    // 200 gross -> 181.82 net; (181.82 - 150) / 181.82 = 17.5 %
    expect(marginPercent({ priceEur: 200, partnerRateEur: 150, priceExVat: false })).toBeCloseTo(17.5)
  })

  it('strips the VAT from a partner rate quoted gross', () => {
    // 165 gross -> 150 net; (200 - 150) / 200 = 25 %
    expect(marginPercent({ priceEur: 200, partnerRateEur: 165, priceExVat: true, partnerRateIncVat: true })).toBeCloseTo(25)
  })

  it('takes a "No VAT" final price as it is', () => {
    expect(marginPercent({ priceEur: 200, partnerRateEur: 150, noVat: true, priceExVat: false })).toBeCloseTo(25)
  })

  it('is null while a rate is missing or the retail price is zero', () => {
    expect(marginPercent({ priceEur: 200, partnerRateEur: null })).toBeNull()
    expect(marginPercent({ priceEur: 0, partnerRateEur: 10 })).toBeNull()
  })
})

describe('NO_VAT_MENTION', () => {
  it('is the legal mention printed on a recap', () => {
    expect(NO_VAT_MENTION).toBe('VAT not applicable – Article 259 A, 4° of the French General Tax Code (CGI)')
  })
})

describe('which bookings carry VAT', () => {
  it('applies French VAT in France and Monaco, and to a booking with no country yet', () => {
    expect(isOutsideFrance('FR')).toBe(false);
    expect(isOutsideFrance('mc')).toBe(false);
    expect(isOutsideFrance(null)).toBe(false);
    expect(isVatExempt({ countryCode: 'FR' })).toBe(false);
  });

  it('bills with no VAT anywhere else, or when "No VAT" is ticked', () => {
    expect(isOutsideFrance('CH')).toBe(true);
    expect(isVatExempt({ countryCode: 'IT' })).toBe(true);
    expect(isVatExempt({ noVat: true, countryCode: 'FR' })).toBe(true);
  });
});

// docs/feature-requests/booking-extras.md
describe('extras', () => {
  const line = { description: 'Waiting time', quantity: 2, unitPriceEur: 50, incVat: false, vatRate: 0.1 }
  const seat = { ...line, description: 'Child seat', unitPriceEur: 12, incVat: true, vatRate: 0.2 }

  it('bills quantity × unit price, with the line’s own VAT', () => {
    expect(extraAmounts(line)).toEqual({ unitNet: 50, net: 100, vat: 10, gross: 110 })
    expect(extraAmounts(seat)).toEqual({ unitNet: 10, net: 20, vat: 4, gross: 24 })
    expect(extraAmounts({ ...line, vatRate: 0 })).toEqual({ unitNet: 50, net: 100, vat: 0, gross: 100 })
  })

  it('reads the decimals the API sends as text', () => {
    expect(extraAmounts({ ...line, quantity: '1.5', unitPriceEur: '40', vatRate: '0.1' }).gross).toBe(66)
  })

  it('sums the lines, and is zero without any', () => {
    expect(extrasTotal([line, seat])).toEqual({ net: 120, vat: 14, gross: 134 })
    expect(extrasTotal(undefined)).toEqual({ net: 0, vat: 0, gross: 0 })
  })

  it('adds the payouts to the partner rate, net or gross as it is quoted', () => {
    const extras = [{ ...line, payout: { ...line, unitPriceEur: 30 } }, { ...seat, payout: null }]
    expect(partnerTotal({ rate: 100, service: 'TSF', extras })).toBe(160)
    expect(partnerTotal({ rate: 100, service: 'TSF', incVat: true, extras })).toBe(166)
    expect(partnerTotal({ rate: 40, hours: 3, service: 'ASD', extras })).toBe(180)
    expect(partnerTotal({ rate: null, service: 'TSF', extras })).toBe(60)
    expect(partnerTotal({ rate: null, service: 'TSF', extras: [] })).toBeNull()
  })

  it('counts extras and payouts in the margin, on the whole ASD amount', () => {
    const extras = [{ ...line, payout: { ...line, unitPriceEur: 30 } }]
    // (150 + 100 − 100 − 60) / 250
    expect(marginPercent({ priceEur: 150, partnerRateEur: 100, extras })).toBeCloseTo(36)
    // (3 × 50 + 100 − 3 × 30 − 60) / 250
    expect(marginPercent({ priceEur: 50, partnerRateEur: 30, hours: 3, service: 'ASD', extras })).toBeCloseTo(40)
  })

  it('tells an unchanged set of extras from a changed one', () => {
    const stored = [{ ...line, id: 'x', quantity: '2', unitPriceEur: '50', vatRate: '0.1', payout: null }]
    expect(sameExtras(stored, [line])).toBe(true)
    expect(sameExtras(stored, [{ ...line, incVat: true }])).toBe(false)
    expect(sameExtras(stored, [{ ...line, payout: line }])).toBe(false)
    expect(sameExtras(stored, [])).toBe(false)
  })
})
