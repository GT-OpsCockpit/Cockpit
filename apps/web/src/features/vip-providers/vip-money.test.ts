import { describe, expect, it } from 'vitest'
import { currencySymbol, formatAmount, needsUsdEquivalent, retailPrice, toUsd, vipCurrency } from './vip-money'

describe('VIP money', () => {
  it('quotes in the country’s own currency, the euro until a country is picked', () => {
    expect(vipCurrency(undefined)).toBe('EUR')
    expect(vipCurrency('GBP')).toBe('GBP')
    expect(vipCurrency('aed')).toBe('AED')
  })

  it('writes an amount with its currency mark', () => {
    expect(currencySymbol('EUR')).toBe('€')
    expect(formatAmount(295, 'EUR')).toBe('295 €')
  })

  it('computes the retail price once the rate and the mark-up are filled in', () => {
    expect(retailPrice('250', '15')).toBe(295)
    expect(retailPrice('', '15')).toBeNull()
    expect(retailPrice('250', '')).toBeNull()
    expect(retailPrice('abc', '15')).toBeNull()
  })

  it('gives the US dollar equivalent only outside Europe and the United States', () => {
    expect(needsUsdEquivalent({ code: 'AE', tz: 'Asia/Dubai', currency: 'AED' })).toBe(true)
    expect(needsUsdEquivalent({ code: 'FR', tz: 'Europe/Paris', currency: 'EUR' })).toBe(false)
    expect(needsUsdEquivalent({ code: 'GB', tz: 'Europe/London', currency: 'GBP' })).toBe(false)
    expect(needsUsdEquivalent({ code: 'US-NY', tz: 'America/New_York', currency: 'USD' })).toBe(false)
    expect(needsUsdEquivalent({ code: 'EC', tz: 'America/Guayaquil', currency: 'USD' })).toBe(false)
    expect(needsUsdEquivalent(undefined)).toBe(false)
  })

  it('converts through the euro', () => {
    // 1 AED = 0.25 EUR, 1 USD = 0.9 EUR → 100 AED = 25 EUR = 27.78 USD
    expect(toUsd(100, 0.25, 0.9)).toBe(28)
  })
})
