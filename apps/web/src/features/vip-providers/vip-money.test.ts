import { describe, expect, it } from 'vitest'
import { currencySymbol, formatAmount, retailPrice, vipCurrency } from './vip-money'

describe('VIP money', () => {
  it('quotes in the country’s currency, the euro until a country is picked', () => {
    expect(vipCurrency(undefined)).toBe('EUR')
    expect(vipCurrency('EUR')).toBe('EUR')
    expect(vipCurrency('GBP')).toBe('GBP')
    expect(vipCurrency('AED')).toBe('USD')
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
})
