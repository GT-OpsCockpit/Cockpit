/**
 * When a trip is expected to end: the drop-off time shown after the pickup
 * in the Bookings list. Pickup time + the driving time Google estimates for
 * that departure + a margin for the service itself.
 */

/** Margin for an ordinary transfer, A to B or to an airport. */
export const TRANSFER_MARGIN_MINUTES = 15;
/** Margin when the passenger is met off a commercial flight (luggage, exit). */
export const AIRPORT_ARRIVAL_MARGIN_MINUTES = 45;

export interface TripForEstimate {
  pickupAt: Date;
  service: string;
  hours: number | null;
  dropoffLocation: string | null;
  pickupIata: string | null;
  flightNumber: string | null;
  tailNbr: string | null;
}

/**
 * A pickup at an airport off a commercial flight — same rule as the
 * nameboard's (apps/web/src/features/bookings/nameboard-rules.ts): an
 * airport pickup with a tail number and no flight number is a private jet,
 * whose passenger is met at the aircraft.
 */
export function isAirportArrival(trip: TripForEstimate): boolean {
  const atAirport = !!trip.pickupIata?.trim() || !!trip.flightNumber?.trim();
  const privateJet =
    atAirport && !trip.flightNumber?.trim() && !!trip.tailNbr?.trim();
  return atAirport && !privateJet;
}

export function marginMinutes(trip: TripForEstimate): number {
  return isAirportArrival(trip)
    ? AIRPORT_ARRIVAL_MARGIN_MINUTES
    : TRANSFER_MARGIN_MINUTES;
}

/** Whether the driving time is needed at all (a disposal has its own hours). */
export function needsTravelTime(trip: TripForEstimate): boolean {
  return trip.service !== 'ASD' && !!trip.dropoffLocation?.trim();
}

/**
 * The estimated end, or null when it can't be told (no drop-off, or no
 * driving time from Google). A disposal (ASD) ends after its booked hours.
 */
export function estimatedEndAt(
  trip: TripForEstimate,
  travelMinutes: number | null,
): Date | null {
  const start = trip.pickupAt.getTime();
  if (trip.service === 'ASD') {
    return trip.hours ? new Date(start + trip.hours * 3_600_000) : null;
  }
  if (!needsTravelTime(trip) || travelMinutes === null) return null;
  return new Date(
    start + (Math.round(travelMinutes) + marginMinutes(trip)) * 60_000,
  );
}

/** What the estimate depends on: recompute only when one of these changed. */
export function estimateInputsChanged(
  before: TripForEstimate & { pickupLocation: string },
  after: TripForEstimate & { pickupLocation: string },
): boolean {
  return (
    before.pickupAt.getTime() !== after.pickupAt.getTime() ||
    before.pickupLocation !== after.pickupLocation ||
    (before.dropoffLocation ?? '') !== (after.dropoffLocation ?? '') ||
    before.service !== after.service ||
    before.hours !== after.hours ||
    (before.pickupIata ?? '') !== (after.pickupIata ?? '') ||
    (before.flightNumber ?? '') !== (after.flightNumber ?? '') ||
    (before.tailNbr ?? '') !== (after.tailNbr ?? '')
  );
}
