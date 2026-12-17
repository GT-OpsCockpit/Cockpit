/**
 * The flight or train a trip is tied to, as the three tracking pages show it
 * under the pickup time (docs/feature-requests/travel-info-on-tracking-links.md):
 * arrival or departure, flight or train, and for a private jet its tail and FBO.
 */
export interface TripForTravelInfo {
  pickupIata: string | null;
  dropoffIata: string | null;
  flightNumber: string | null;
  tailNbr: string | null;
  fboAddress: string | null;
  trainNumber: string | null;
  trainObservation: string | null;
}

export interface TravelInfo {
  label: string;
  main: string;
  detail: string | null;
}

const clean = (value: string | null): string => value?.trim() ?? '';

/** Null when the trip involves neither an airport nor a train. */
export function travelInfo(trip: TripForTravelInfo): TravelInfo | null {
  const pickupIata = clean(trip.pickupIata).toUpperCase();
  const dropoffIata = clean(trip.dropoffIata).toUpperCase();
  const flight = clean(trip.flightNumber);
  const tail = clean(trip.tailNbr);
  const fbo = clean(trip.fboAddress);
  if (pickupIata || dropoffIata || flight || tail || fbo) {
    // Same reading as vipDirection: met off the plane at the pickup airport,
    // dropped at the drop-off one. No code, no guess.
    const direction = pickupIata ? 'Arrival' : dropoffIata ? 'Departure' : null;
    const privateJet = !flight && !!tail;
    const kind = privateJet ? 'Private jet' : 'Flight';
    return {
      label: ['✈', direction && `${direction} ·`, kind]
        .filter(Boolean)
        .join(' '),
      main: [flight || (tail && `Tail ${tail}`), pickupIata || dropoffIata]
        .filter(Boolean)
        .join(' · '),
      detail: fbo ? `FBO: ${fbo}` : null,
    };
  }
  const train = clean(trip.trainNumber);
  const remark = clean(trip.trainObservation);
  if (train || remark) {
    // The train block only exists for a pickup at a station: always an arrival.
    return {
      label: '🚆 Arrival · Train',
      main: train || remark,
      detail: train && remark ? remark : null,
    };
  }
  return null;
}
