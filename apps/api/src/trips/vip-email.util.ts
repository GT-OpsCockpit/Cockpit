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
  vehicleType: { name: string } | null;
  luggageCount: number | null;
  flightNumber: string | null;
  /** Text typed into the Nameboard field. */
  nameboard: string | null;
}

/** The VIP Meet & Greet company asked, and the airports it serves. */
export interface VipProviderForEmail {
  name: string;
  email: string;
  phone?: string;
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
  if (dropoff && served.has(dropoff))
    return { kind: 'Departure', airport: dropoff };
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
  const local = DateTime.fromJSDate(trip.pickupAt).setZone(
    trip.timezone ?? 'utc',
  );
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
    `Vehicle type: ${trip.vehicleType?.name ?? DASH}`,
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
    ...(direction?.kind === 'Departure'
      ? [
          'The meeting point at the airport is required to validate it; a contact number on the day is welcome.',
        ]
      : ['A contact number on the day is welcome when you validate.']),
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

/** Tells the VIP company that a service it was asked for is no longer needed. */
export function buildVipCancellationEmail(
  trip: TripForVipEmail,
  provider: VipProviderForEmail,
  companyName: string | null,
): VipEmailDraft {
  const local = DateTime.fromJSDate(trip.pickupAt).setZone(
    trip.timezone ?? 'utc',
  );
  const direction = vipDirection(trip, provider.airports);
  return {
    to: provider.email,
    subject: `CANCELLED - VIP MEET & GREET - ${trip.ref}${direction ? ` - ${direction.airport}` : ''}`,
    body: [
      'Dear Team,',
      '',
      'Please note that the following VIP Meet & Greet service is CANCELLED :',
      '',
      `Ref: ${trip.ref}`,
      ...(direction
        ? [`Service: ${direction.kind} - ${direction.airport}`]
        : []),
      `Service date: ${local.toFormat('dd/MM/yyyy')}`,
      `Pickup time: ${local.toFormat('HH:mm')} (${local.toFormat('hh:mm a')})`,
      `Flight: ${trip.flightNumber || DASH}`,
      `Lead passenger: ${trip.passengerName || DASH}`,
      `Number of passengers: ${trip.paxCount ?? DASH}`,
      '',
      'Please do not send anyone for this service, and confirm by return that it is cancelled on your side.',
      '',
      'Thank you,',
      '',
      'Best,',
      companyName || 'the dispatch team',
    ].join('\n'),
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

const VIP_NOTE = /\n?Meet & Greet Service - (?:Arrival|Departure)[^\n]*/g;

/** A typed value on one line (the note is one line, replaced as a whole). */
const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim();

/**
 * The line put in the driver's Info when a VIP Meet & Greet is booked — the
 * direction of the service, then the meeting point and contact number once the
 * VIP company has validated.
 */
export function vipDriverNote(
  kind: 'Arrival' | 'Departure',
  validated?: { meetingPoint: string | null; phone: string | null } | null,
  providerPhone?: string | null,
): string {
  const parts = [`Meet & Greet Service - ${kind}`];
  if (providerPhone) parts.push(`Provider phone: ${oneLine(providerPhone)}`);
  if (validated?.meetingPoint)
    parts.push(`Meeting point: ${oneLine(validated.meetingPoint)}`);
  if (validated?.phone)
    parts.push(`On-site contact: ${oneLine(validated.phone)}`);
  return parts.join(' - ');
}

/** The Info text with the VIP line set to `note`, or removed when null; the rest of the text is untouched. */
export function withVipNote(
  instructions: string | null,
  note: string | null,
): string | null {
  const base = (instructions ?? '').replace(VIP_NOTE, '').trim();
  const next = note ? (base ? `${base}\n${note}` : note) : base;
  return next || null;
}

/** The VIP line of an Info text, or null — to tell whether a booking's VIP note changed. */
export function vipNoteOf(instructions: string | null): string | null {
  return (
    /Meet & Greet Service - (?:Arrival|Departure)[^\n]*/.exec(
      instructions ?? '',
    )?.[0] ?? null
  );
}
