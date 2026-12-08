/**
 * A VIP Meet & Greet rate with the provider's mark-up applied as a margin on
 * the selling price — rate / (1 - mark-up) — rounded up to the next multiple
 * of 5 €. Done in whole cents so a result that is exactly a multiple of 5
 * (80 € at 50 %) is not pushed up by floating point.
 */
export function priceWithMarkUp(rate, markUpPercent) {
  const cents = Math.round(rate * 100)
  // cents * 100 / (100 - %) is the price in cents; one step of 5 € is 500 cents.
  return Math.ceil((cents * 100) / ((100 - markUpPercent) * 500)) * 5
}
