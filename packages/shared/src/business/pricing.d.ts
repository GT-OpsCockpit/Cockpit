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
  hours?: number | null;
  service?: string | null;
  extras?: ExtraInput[] | null;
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

/** One extra line, or the partner payout under it. Decimals may come as text or as a Prisma Decimal. */
export interface ExtraLineInput {
  quantity: unknown;
  unitPriceEur: unknown;
  /** The unit price is gross (incl. VAT) rather than net. */
  incVat: boolean;
  /** 0.1, 0.2, or 0 for no VAT. */
  vatRate: unknown;
}
export interface ExtraInput extends ExtraLineInput {
  payout?: ExtraLineInput | null;
}
export function extraAmounts(line: ExtraLineInput): InvoiceAmounts & { unitNet: number };
export function extrasTotal(lines?: ExtraLineInput[] | null): InvoiceAmounts;
export function payoutsOf(extras?: ExtraInput[] | null): ExtraLineInput[];
/** The partner's rate plus the payouts, net or gross as the rate is quoted; null with neither. */
export function partnerTotal(
  input: AsdTotalInput & { incVat?: boolean | null; extras?: ExtraInput[] | null },
): number | null;
type DescribedExtra = ExtraLineInput & { description: string; payout?: (ExtraLineInput & { description: string }) | null };
export function sameExtras(a?: DescribedExtra[] | null, b?: DescribedExtra[] | null): boolean;
