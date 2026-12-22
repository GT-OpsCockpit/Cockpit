import { asdTotal, billedAmount, extraAmounts, invoiceAmounts, isVatExempt } from './pricing.js';

/**
 * The lines a list of bookings makes on an invoice or a quote, in pickup order:
 * the booking, then its VIP Meet & Greet, then each extra, with their own VAT.
 *
 * Shared because an invoice works them out when it is read (web) and a quote
 * freezes them when it is made (api, docs/feature-requests/quote-page.md).
 *
 * Plain JS (not .ts) for the same reason as validation/email.js — see the
 * comment there.
 */
export function billingLines(trips, vatRate) {
  return trips
    .slice()
    .sort((a, b) => new Date(a.pickupAt).getTime() - new Date(b.pickupAt).getTime())
    .flatMap((trip) => {
      const rate = trip.priceEur != null ? Number(trip.priceEur) : null;
      // A price entered excluding VAT is the net itself; an older one is
      // VAT-included and shown without its VAT; a booking with no VAT (ticked, or outside France) is final.
      const exempt = isVatExempt(trip);
      const flags = { noVat: exempt, priceExVat: trip.priceExVat };
      const service = { rate, hours: trip.hours, service: trip.service };
      const [date, time] = localPickup(trip);
      const row = {
        ref: trip.ref,
        date,
        time,
        // An agency matches the line with the car (docs/feature-requests/event-sticker.md).
        passenger: trip.sticker ? `${trip.passengerName} – Sticker ${trip.sticker}` : trip.passengerName,
        pickup: trip.pickupLocation,
        dropoff: trip.dropoffLocation ?? '',
        category: trip.vehicleType?.name || '—',
        unitPrice: invoiceAmounts(rate ?? 0, flags, vatRate).net,
        // An ASD without hours is billed at its bare rate, so its quantity is 1 too.
        quantity: asdTotal(service) != null ? Number(trip.hours) : 1,
        ...invoiceAmounts(billedAmount(service) ?? 0, flags, vatRate),
        noVat: exempt,
      };
      const vip = vipLine(trip, row);
      // Each extra is named by its description (docs/feature-requests/booking-extras.md).
      const extras = trip.extras.map((extra) => {
        const { unitNet, ...amounts } = extraAmounts(extra);
        return {
          ...row,
          ...amounts,
          category: extra.description,
          unitPrice: unitNet,
          quantity: Number(extra.quantity),
          noVat: Number(extra.vatRate) === 0,
        };
      });
      return [row, ...(vip ? [vip] : []), ...extras];
    });
}

/** The pickup as `yyyy-MM-dd` and `HH:mm`, on the clock of the place it happens. */
function localPickup(trip) {
  // Swedish writes a date the ISO way: "2026-06-01 14:30".
  return new Date(trip.pickupAt)
    .toLocaleString('sv-SE', { timeZone: trip.timezone ?? 'UTC', dateStyle: 'short', timeStyle: 'short' })
    .split(' ');
}

/** The "VIP Meet & Greet" line that follows a booking's own line, or null when none was booked. */
function vipLine(trip, base) {
  if (!trip.vipPriceEur) return null;
  const vatRate = Number(trip.vipVatRate ?? 0);
  const noVat = vatRate === 0;
  const amounts = invoiceAmounts(Number(trip.vipPriceEur), { noVat, priceExVat: !trip.vipPriceIncVat }, vatRate);
  return { ...base, ...amounts, category: 'VIP Meet & Greet', unitPrice: amounts.net, quantity: 1, noVat };
}
