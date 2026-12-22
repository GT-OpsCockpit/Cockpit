import type { ExtraLineInput } from './pricing.js';

/** A booking as billed. Decimals may come as text or as a Prisma Decimal, dates as text or a Date. */
export interface BillableTrip {
  ref: string;
  pickupAt: string | Date;
  timezone?: string | null;
  passengerName: string;
  sticker?: string | null;
  pickupLocation: string;
  dropoffLocation?: string | null;
  countryCode?: string | null;
  service?: string | null;
  hours?: number | null;
  priceEur?: unknown;
  noVat?: boolean | null;
  priceExVat?: boolean | null;
  vipPriceEur?: unknown;
  vipVatRate?: unknown;
  vipPriceIncVat?: boolean | null;
  vehicleType?: { name: string } | null;
  extras: (ExtraLineInput & { description: string })[];
}

export interface BillingLine {
  ref: string;
  date: string;
  time: string;
  passenger: string;
  pickup: string;
  dropoff: string;
  category: string;
  /** Price of one unit: the hourly rate for an ASD, the flat price otherwise. */
  unitPrice: number;
  /** Hours for an ASD, 1 for a transfer. */
  quantity: number;
  net: number;
  vat: number;
  gross: number;
  /** The amount is final (CGI art. 259 A, 4°): no net / VAT is shown for it. */
  noVat: boolean;
}

/** `vatRate` is the one of the bookings themselves (10 % by default); a VIP M&G and an extra carry their own. */
export function billingLines(trips: BillableTrip[], vatRate?: number): BillingLine[];
