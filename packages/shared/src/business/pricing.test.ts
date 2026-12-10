import { describe, expect, it } from 'vitest'
import { billedAmount, invoiceAmounts, isOutsideFrance, isVatExempt, marginPercent, retailNet, NO_VAT_MENTION } from './pricing.js'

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
    expect(NO_VAT_MENTION).toBe('TVA non applicable – article 259 A, 4° du CGI')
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
