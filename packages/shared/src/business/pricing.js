/**
 * Booking margin — ported from the legacy's updateMarginHint
 * (common.js:1286-1300). Two formulas depending on where the job happens:
 *
 * - France: margin = (retail − partner) / retail
 * - Abroad: margin = ((retail / 1.1) − partner) / (retail / 1.1)
 *   French VAT is stripped from the retail price before comparing, because a
 *   foreign partner's rate carries none to strip.
 *
 * The /1.1 is about VAT, not currency, so it holds unchanged now that both
 * amounts are stored in EUR (the legacy stored each in its own local
 * currency under a column named priceEur — see docs/LEGACY_PARITY_AUDIT.md).
 *
 * Returns null when the margin isn't computable yet (no retail price, a zero
 * retail price, or no partner rate) — the caller shows nothing rather than
 * a misleading 0%.
 */
const FRANCE_COUNTRY_CODE = 'FR';
const FRENCH_VAT_MULTIPLIER = 1.1;

export function marginPercent({ priceEur, partnerRateEur, countryCode, priceExVat }) {
  if (priceEur == null || partnerRateEur == null) return null;
  if (!Number.isFinite(priceEur) || !Number.isFinite(partnerRateEur)) return null;
  if (priceEur === 0) return null;
  // A price entered excluding VAT is already the base; an older, VAT-included
  // one has its VAT stripped abroad (see the formulas above).
  const base =
    priceExVat || countryCode === FRANCE_COUNTRY_CODE ? priceEur : priceEur / FRENCH_VAT_MULTIPLIER;
  return ((base - partnerRateEur) / base) * 100;
}

/**
 * For an "ASD" (at disposal) booking, Retail net and Partner rate net hold an
 * HOURLY rate — this is the resulting grand total, shown under each field so
 * the hourly figure isn't mistaken for the full booking price
 * (legacy updateAsdTotalHints, common.js:1344-1379). Null for any other
 * service, or while the rate/hours aren't both filled in.
 */
export function asdTotal({ rate, hours, service }) {
  if (service !== 'ASD') return null;
  if (rate == null || hours == null) return null;
  if (!Number.isFinite(rate) || !Number.isFinite(hours)) return null;
  return rate * hours;
}

/**
 * What a rate comes to once billed: for an ASD booking the hourly rate times
 * the hours, for any other service the rate itself (a flat price). Falls back
 * to the bare rate for an ASD booking whose hours are missing, and null when
 * there is no rate. Used wherever an amount is summed or invoiced.
 */
export function billedAmount({ rate, hours, service }) {
  if (rate == null) return null;
  return asdTotal({ rate, hours, service }) ?? rate;
}

/**
 * The net of a retail amount. What the customer is quoted (Retail) includes
 * VAT, so an invoice shows it divided by 1 + the VAT rate (1.1 at 10%),
 * rounded to the cent. `multiplier` defaults to the French 1.1 the margin
 * formula already strips.
 */
export function retailNet(amount, multiplier = FRENCH_VAT_MULTIPLIER) {
  return Math.round((amount / multiplier) * 100) / 100;
}

/**
 * The currency a Retail net figure is quoted in.
 *
 * What we charge the customer is priced in one of four currencies, whatever
 * the country's own: the euro zone in EUR, Switzerland in CHF, the UK in GBP,
 * everywhere else in USD (bookingCurrency, common.js:1193-1201). Distinct from
 * the Partner rate, which is quoted in the currency of the country the job
 * runs in — so a booking in Japan is charged in USD while its partner is paid
 * in JPY, and showing "≈ … JPY" under Retail net says the wrong thing.
 *
 * Independent of where the amounts are *stored*: v2 stores both in EUR (see
 * LEGACY_PARITY_AUDIT §7.1). This is the unit the figure is read in.
 */
const RETAIL_CURRENCIES = ['EUR', 'CHF', 'GBP'];

export function retailCurrency(countryCurrency) {
  if (!countryCurrency) return null;
  const code = String(countryCurrency).trim().toUpperCase();
  return RETAIL_CURRENCIES.includes(code) ? code : 'USD';
}

/**
 * An ASD duration as a person reads it: 3 → "3h", 2.5 → "2h30". Null/undefined
 * (not filled in yet) → "?h".
 */
export function formatHours(hours) {
  if (hours == null || !Number.isFinite(Number(hours))) return '?h';
  const value = Number(hours);
  const whole = Math.floor(value);
  const minutes = Math.round((value - whole) * 60);
  return minutes ? `${whole}h${String(minutes).padStart(2, '0')}` : `${whole}h`;
}

/**
 * French VAT applies to a passenger-transport booking in France — Monaco
 * counts as France here, as everywhere else we place a booking. Anywhere else
 * the transport is not taxed in France (CGI art. 259 A, 4°) and is billed with
 * no VAT. A booking with no country yet is read as French.
 */
export function isOutsideFrance(countryCode) {
  if (!countryCode) return false;
  const code = String(countryCode).trim().toUpperCase();
  return code !== 'FR' && code !== 'MC';
}

/** Whether a booking is billed with no VAT: ticked "No VAT", or done outside France. */
export function isVatExempt({ noVat, countryCode } = {}) {
  return !!noVat || isOutsideFrance(countryCode);
}

const round2 = (n) => Math.round(n * 100) / 100;

/**
 * What a booking's billed amount becomes on an invoice: Net / VAT / Gross.
 *
 * - `priceExVat` (every booking entered since the switch to prices excluding
 *   VAT): the amount IS the net; VAT is added on top.
 * - otherwise (older bookings): the amount is VAT-included and is divided by
 *   1 + the VAT rate to get the net.
 * - `noVat` (CGI art. 259 A, 4°): the amount is final — net = gross, no VAT.
 */
export function invoiceAmounts(amount, { noVat, priceExVat } = {}, vatRate = FRENCH_VAT_MULTIPLIER - 1) {
  if (noVat) {
    const net = round2(amount);
    return { net, vat: 0, gross: net };
  }
  const net = priceExVat ? round2(amount) : retailNet(amount, 1 + vatRate);
  const vat = round2(net * vatRate);
  return { net, vat, gross: round2(net + vat) };
}

/** The legal mention printed on a recap that carries a "No VAT" amount. */
export const NO_VAT_MENTION = 'TVA non applicable – article 259 A, 4° du CGI';
