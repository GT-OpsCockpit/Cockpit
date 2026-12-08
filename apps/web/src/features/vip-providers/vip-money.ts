import { priceWithMarkUp } from '@cockpit/shared'

/** The currency VIP rates are quoted in: the country's own (the euro until a country is picked). */
export function vipCurrency(countryCurrency: string | undefined): string {
  return countryCurrency?.trim().toUpperCase() || 'EUR'
}

/**
 * Outside Europe and the United States a price is also given in US dollars, the
 * currency those markets are read in. Europe is told apart by the country's time
 * zone; a country already quoted in dollars needs no equivalent.
 */
export function needsUsdEquivalent(country: { code: string; tz: string; currency: string } | undefined): boolean {
  if (!country) return false
  if (country.code === 'US' || country.code.startsWith('US-')) return false
  if (country.tz.startsWith('Europe/')) return false
  return country.currency.toUpperCase() !== 'USD'
}

/** "€", "£", "CHF", "AED" — the short mark shown next to an amount. */
export function currencySymbol(currency: string): string {
  try {
    const part = new Intl.NumberFormat('en', { style: 'currency', currency, currencyDisplay: 'narrowSymbol' })
      .formatToParts(0)
      .find((p) => p.type === 'currency')
    return part?.value ?? currency
  } catch {
    return currency
  }
}

export function formatAmount(amount: number, currency: string): string {
  return `${amount.toLocaleString('en-GB', { maximumFractionDigits: 2 })} ${currencySymbol(currency)}`
}

/** The retail price of a rate: rate ÷ (1 − mark-up), rounded up to a multiple of 5 — null while either is not filled in. */
export function retailPrice(rate: string | undefined, markUp: string | undefined): number | null {
  if (!rate?.trim() || !markUp?.trim()) return null
  const rateNumber = Number(rate)
  const markUpNumber = Number(markUp)
  if (!Number.isFinite(rateNumber) || rateNumber < 0 || !Number.isFinite(markUpNumber)) return null
  return priceWithMarkUp(rateNumber, markUpNumber)
}

/** An amount in a currency, in US dollars, from each currency's euro value (euros per one unit) — whole dollars. */
export function toUsd(amount: number, eurPerUnit: number, eurPerUsd: number): number {
  return Math.round((amount * eurPerUnit) / eurPerUsd)
}
