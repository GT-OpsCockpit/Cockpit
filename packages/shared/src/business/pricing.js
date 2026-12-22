/**
 * Booking margin: (retail net − partner net) / retail net, both amounts taken
 * net of VAT. The retail price is net when entered excluding VAT (or when it is
 * a "No VAT" final price), else its VAT is stripped; the partner rate is net
 * unless quoted gross (incl. VAT), then its VAT is stripped too. The 10 % French
 * VAT is the one the invoice applies to a transfer. The booking's extras add to the
 * retail side and their payouts to the partner's, each with its own VAT.
 *
 * Returns null when the margin isn't computable yet (no retail price, a zero
 * retail price, or no partner rate) — the caller shows nothing rather than
 * a misleading 0%.
 */
const FRENCH_VAT_MULTIPLIER = 1.1;

export function marginPercent({ priceEur, partnerRateEur, noVat, priceExVat, partnerRateIncVat, hours, service, extras }) {
  if (priceEur == null || partnerRateEur == null) return null;
  if (!Number.isFinite(priceEur) || !Number.isFinite(partnerRateEur)) return null;
  if (priceEur === 0) return null;
  // Whole amounts, not hourly rates: the extras and payouts are added to them.
  const retail = billedAmount({ rate: priceEur, hours, service });
  const partner = billedAmount({ rate: partnerRateEur, hours, service });
  const retailNetAmount =
    (noVat || priceExVat !== false ? retail : retail / FRENCH_VAT_MULTIPLIER) + extrasTotal(extras).net;
  const partnerNetAmount =
    (partnerRateIncVat ? partner / FRENCH_VAT_MULTIPLIER : partner) + extrasTotal(payoutsOf(extras)).net;
  return ((retailNetAmount - partnerNetAmount) / retailNetAmount) * 100;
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

/**
 * One extra line of a booking (or its partner payout, the same line): quantity
 * × unit price, entered net or gross, with its own VAT rate (0 = no VAT).
 * See docs/feature-requests/booking-extras.md.
 */
export function extraAmounts({ quantity, unitPriceEur, incVat, vatRate }) {
  const rate = Number(vatRate);
  const flags = { noVat: rate === 0, priceExVat: !incVat };
  const unitPrice = Number(unitPriceEur);
  return {
    unitNet: invoiceAmounts(unitPrice, flags, rate).net,
    ...invoiceAmounts(unitPrice * Number(quantity), flags, rate),
  };
}

/** Net / VAT / Gross of all the lines together. */
export function extrasTotal(lines) {
  const total = { net: 0, vat: 0, gross: 0 };
  for (const line of lines ?? []) {
    const { net, vat, gross } = extraAmounts(line);
    total.net = round2(total.net + net);
    total.vat = round2(total.vat + vat);
    total.gross = round2(total.gross + gross);
  }
  return total;
}

/** The partner payouts recorded under a booking's extras. */
export function payoutsOf(extras) {
  return (extras ?? []).flatMap((extra) => (extra.payout ? [extra.payout] : []));
}

/**
 * What the partner is paid in all: their rate plus the payouts, these taken net
 * or gross as the rate itself is quoted. Null with neither.
 */
export function partnerTotal({ rate, hours, service, incVat, extras }) {
  const base = billedAmount({ rate, hours, service });
  const payouts = payoutsOf(extras);
  if (base == null && payouts.length === 0) return null;
  const total = extrasTotal(payouts);
  return round2((base ?? 0) + (incVat ? total.gross : total.net));
}

/** Whether two sets of extras bill and pay the same — stored ones against edited ones. */
export function sameExtras(a, b) {
  const line = (l) => l && [l.description, Number(l.quantity), Number(l.unitPriceEur), !!l.incVat, Number(l.vatRate)];
  const key = (extras) => JSON.stringify((extras ?? []).map((e) => [line(e), line(e.payout) ?? null]));
  return key(a) === key(b);
}

/** The legal mention printed on a recap that carries a "No VAT" amount. */
export const NO_VAT_MENTION = 'VAT not applicable – Article 259 A, 4° of the French General Tax Code (CGI)';
