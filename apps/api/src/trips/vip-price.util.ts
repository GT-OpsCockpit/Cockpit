import { priceWithMarkUp } from '@cockpit/shared';

/** One airport's rates of a VIP provider (arrivals grid, and the departures' when they differ). */
export interface VipRateForPrice {
  airportIata: string;
  baseRate: number;
  paxIncluded: number;
  luggageIncluded: number;
  extraPaxRate: number;
  extraLuggageRate: number;
  markUpPercent: number;
  sameForDepartures: boolean;
  departureBaseRate: number | null;
  departurePaxIncluded: number | null;
  departureLuggageIncluded: number | null;
  departureExtraPaxRate: number | null;
  departureExtraLuggageRate: number | null;
  departureMarkUpPercent: number | null;
}

/**
 * The retail price of a VIP Meet & Greet, in the provider's currency: the base
 * rate plus each passenger and bag beyond what it includes, then the provider's
 * mark-up (rate / (1 - mark-up), rounded up to a multiple of 5). A departure
 * uses its own grid unless "same for departures" is set.
 */
export function vipRetailAmount(
  rate: VipRateForPrice,
  kind: 'Arrival' | 'Departure',
  pax: number,
  bags: number,
): number {
  const own = kind === 'Departure' && !rate.sameForDepartures;
  const base = own ? (rate.departureBaseRate ?? 0) : rate.baseRate;
  const paxIncluded = own ? (rate.departurePaxIncluded ?? 0) : rate.paxIncluded;
  const bagsIncluded = own
    ? (rate.departureLuggageIncluded ?? 0)
    : rate.luggageIncluded;
  const extraPax = own ? (rate.departureExtraPaxRate ?? 0) : rate.extraPaxRate;
  const extraBag = own
    ? (rate.departureExtraLuggageRate ?? 0)
    : rate.extraLuggageRate;
  const markUp = own ? (rate.departureMarkUpPercent ?? 0) : rate.markUpPercent;
  const cost =
    base +
    Math.max(0, pax - paxIncluded) * extraPax +
    Math.max(0, bags - bagsIncluded) * extraBag;
  return priceWithMarkUp(cost, markUp);
}

/** France: M&G is billed with 20 % VAT; anywhere else, none. */
export const VIP_FRENCH_VAT_RATE = 0.2;
