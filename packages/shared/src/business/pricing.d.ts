export interface MarginInput {
  priceEur?: number | null;
  partnerRateEur?: number | null;
  /** Kept for callers that still pass it; the margin no longer depends on the country. */
  countryCode?: string | null;
  /** The retail price is a final "No VAT" price: taken as it is. */
  noVat?: boolean | null;
  /** The retail price is entered excluding VAT (false: it includes VAT, which is stripped). */
  priceExVat?: boolean | null;
  /** The partner rate is quoted gross (incl. VAT): its VAT is stripped. */
  partnerRateIncVat?: boolean | null;
}

export function marginPercent(input: MarginInput): number | null;

export interface AsdTotalInput {
  rate?: number | null;
  hours?: number | null;
  service?: string | null;
}

export function asdTotal(input: AsdTotalInput): number | null;

/** A VAT-inclusive retail amount without its VAT: amount / multiplier (1.1 by default), to the cent. */
export function retailNet(amount: number, multiplier?: number): number;

/** A rate as billed: hourly rate × hours for ASD, the flat rate otherwise; null without a rate. */
export function billedAmount(input: AsdTotalInput): number | null;

/** The currency a Retail net figure is quoted in — EUR/CHF/GBP, USD everywhere else. */
export function retailCurrency(countryCurrency?: string | null): string | null;

export function formatHours(hours: number | null | undefined): string;

/** Whether a booking in this country is outside French VAT (anywhere but France and Monaco). */
export function isOutsideFrance(countryCode: string | null | undefined): boolean;
/** Whether a booking is billed with no VAT: ticked "No VAT", or done outside France. */
export function isVatExempt(input: { noVat?: boolean | null; countryCode?: string | null }): boolean;

export interface InvoiceAmountFlags {
  noVat?: boolean | null;
  priceExVat?: boolean | null;
}
export interface InvoiceAmounts {
  net: number;
  vat: number;
  gross: number;
}
/** Net / VAT / Gross of a booking's billed amount — see pricing.js for the three cases. */
export function invoiceAmounts(amount: number, flags?: InvoiceAmountFlags, vatRate?: number): InvoiceAmounts;
export const NO_VAT_MENTION: string;
