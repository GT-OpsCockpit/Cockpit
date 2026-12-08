import { priceWithMarkUp, retailCurrency } from '@cockpit/shared'

/** The currency VIP rates are quoted in: the country's, as the rest of the app reads it (EUR when no country is picked yet). */
export function vipCurrency(countryCurrency: string | undefined): string {
  return retailCurrency(countryCurrency) ?? 'EUR'
}

/** "€", "£", "CHF", "$" — the short mark shown next to an amount. */
export function currencySymbol(currency: string): string {
  const part = new Intl.NumberFormat('en', { style: 'currency', currency, currencyDisplay: 'narrowSymbol' })
    .formatToParts(0)
    .find((p) => p.type === 'currency')
  return part?.value ?? currency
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
