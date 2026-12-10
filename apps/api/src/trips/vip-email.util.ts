import { DateTime } from 'luxon';

/** The trip fields the VIP Meet & Greet request reads. */
export interface TripForVipEmail {
  ref: string;
  pickupAt: Date;
  timezone: string | null;
  pickupLocation: string;
  dropoffLocation: string | null;
  pickupIata: string | null;
  dropoffIata: string | null;
  passengerName: string;
  paxCount: number | null;
  luggageCount: number | null;
  flightNumber: string | null;
  /** Text typed into the Nameboard field. */
  nameboard: string | null;
}

/** The VIP Meet & Greet company asked, and the airports it serves. */
export interface VipProviderForEmail {
  name: string;
  email: string;
  airports: string[];
}

export interface VipEmailDraft {
  to: string;
  subject: string;
  /** Plain text. */
  body: string;
}

const DASH = '—';

/**
 * Which way the passenger goes through the airport the provider serves: the
 * pickup at that airport is an arrival (the passenger is met off the plane),
 * the drop-off at it is a departure (the service ends at the airport).
 */
export function vipDirection(
  trip: Pick<TripForVipEmail, 'pickupIata' | 'dropoffIata'>,
  airports: string[],
): { kind: 'Arrival' | 'Departure'; airport: string } | null {
  const served = new Set(airports.map((a) => a.toUpperCase()));
  const pickup = trip.pickupIata?.toUpperCase();
  const dropoff = trip.dropoffIata?.toUpperCase();
  if (pickup && served.has(pickup)) return { kind: 'Arrival', airport: pickup };
  if (dropoff && served.has(dropoff)) return { kind: 'Departure', airport: dropoff };
  return null;
}

/**
 * The request sent to a VIP Meet & Greet company once a booking that uses it is
 * created: the date and time of the service, the flight, the lead passenger,
 * how many people and how many bags. The welcome board is attached to the
 * email by the sender (`hasNameboardFile`), not described by a link.
 */
export function buildVipEmail(
  trip: TripForVipEmail,
  provider: VipProviderForEmail,
  options: { companyName: string | null; hasNameboardFile: boolean },
): VipEmailDraft {
  const local = DateTime.fromJSDate(trip.pickupAt).setZone(trip.timezone ?? 'utc');
  const direction = vipDirection(trip, provider.airports);

  const lines = [
    'Dear Team,',
    '',
    'Please find below a VIP Meet & Greet service request :',
    '',
    `Ref: ${trip.ref}`,
    ...(direction ? [`Service: ${direction.kind} - ${direction.airport}`] : []),
    `Service date: ${local.toFormat('dd/MM/yyyy')}`,
    `Flight: ${trip.flightNumber || DASH}`,
    `Lead passenger: ${trip.passengerName || DASH}`,
    `Number of passengers: ${trip.paxCount ?? DASH}`,
    `Number of bags: ${trip.luggageCount ?? DASH}`,
    `Pickup time: ${local.toFormat('HH:mm')} (${local.toFormat('hh:mm a')})`,
    `Pickup location: ${trip.pickupLocation || DASH}`,
    `Drop-off: ${trip.dropoffLocation || DASH}`,
    ...(options.hasNameboardFile
      ? ['', 'The welcome board is attached to this email.']
      : trip.nameboard
        ? ['', `Nameboard: ${trip.nameboard}`]
        : []),
    '',
    'Please confirm you can take care of this service using the validation link below.',
    'The meeting point and a contact number on the day are mandatory to validate it.',
    '',
    'Thank you,',
    '',
    'Best,',
    options.companyName || 'the dispatch team',
  ];

  return {
    to: provider.email,
    subject: `VIP MEET & GREET - ${trip.ref}${direction ? ` - ${direction.airport}` : ''}`,
    body: lines.join('\n'),
  };
}

/** The fields that, once changed, make an old validation link stop working. */
export function vipFingerprint(trip: {
  pickupAt: Date;
  flightNumber: string | null;
  passengerName: string;
  paxCount: number | null;
  luggageCount: number | null;
  pickupLocation: string;
  vipProviderId: string | null;
}): string {
  return JSON.stringify([
    trip.vipProviderId,
    trip.pickupAt.getTime(),
    trip.flightNumber ?? '',
    trip.passengerName,
    trip.paxCount,
    trip.luggageCount,
    trip.pickupLocation,
  ]);
}
