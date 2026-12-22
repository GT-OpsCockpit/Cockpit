import { BRAND } from '../common/mailer/brand';
import { randomBytes } from 'node:crypto';
import { DateTime } from 'luxon';
import { confirmationRecipients } from '@cockpit/shared';
import { escapeHtml } from './partner-link.util';
import {
  travelInfo,
  travelInfoHtml,
  travelInfoText,
  type TripForTravelInfo,
} from './travel-info.util';
import type { ClientEta } from './client-eta.util';

/**
 * The client confirmation email and its tracking link — see
 * docs/feature-requests/client-email-confirmation.md.
 */
export enum ClientEmailKind {
  CONFIRMED = 'CONFIRMED',
  UPDATED = 'UPDATED',
  CANCELLED = 'CANCELLED',
}

/** How long the link keeps working after the end of the service. */
export const CLIENT_TRACK_GRACE_HOURS = 72;

/** 32 random bytes: the link's only credential, never derived from the guessable ref. */
export function newClientTrackToken(): string {
  return randomBytes(32).toString('base64url');
}

interface TripForExpiry {
  pickupAt: Date;
  hours: number | null;
  steps: { step: string; occurredAt: Date }[];
}

/**
 * The end of the service is the "Dropped off" time; a trip never marked
 * dropped off ends at its pickup time plus the hours booked (disposals).
 * The link works until 72 h after that.
 */
export function clientTrackExpiresAt(trip: TripForExpiry): Date {
  const dropped = trip.steps.find((s) => s.step === 'DROPPED');
  const end = dropped
    ? dropped.occurredAt.getTime()
    : trip.pickupAt.getTime() + (trip.hours ?? 0) * 3_600_000;
  return new Date(end + CLIENT_TRACK_GRACE_HOURS * 3_600_000);
}

interface TripForClientChange {
  pickupAt: Date;
  pickupLocation: string;
  dropoffLocation: string | null;
  service: string;
  paxCount: number | null;
  passengerName: string;
  sticker?: string | null;
  vehicleType: { name: string } | null;
}

/** What the client was told in their confirmation: a change here sends them an "Updated" email. */
export function clientRelevantChange(
  before: TripForClientChange,
  after: TripForClientChange,
): boolean {
  return (
    before.pickupAt.getTime() !== after.pickupAt.getTime() ||
    before.pickupLocation !== after.pickupLocation ||
    (before.dropoffLocation ?? '') !== (after.dropoffLocation ?? '') ||
    before.service !== after.service ||
    before.paxCount !== after.paxCount ||
    before.passengerName !== after.passengerName ||
    (before.sticker ?? '') !== (after.sticker ?? '') ||
    (before.vehicleType?.name ?? null) !== (after.vehicleType?.name ?? null)
  );
}

interface TripForClientEmailDecision extends TripForClientChange {
  emailConfirmation: boolean;
  clientConfirmationSentAt: Date | null;
  assignmentCancelled: boolean;
}

/**
 * The email, if any, the client gets after an edit: the confirmation when none
 * went out yet (box just ticked, a new customer, an earlier send that failed)
 * or when a cancelled booking is back on, then an update whenever what they
 * were told changes.
 */
export function clientEmailAfterEdit(
  before: TripForClientEmailDecision,
  after: TripForClientEmailDecision,
): ClientEmailKind | null {
  if (!after.emailConfirmation) return null;
  if (!after.clientConfirmationSentAt) return ClientEmailKind.CONFIRMED;
  if (before.assignmentCancelled && !after.assignmentCancelled) {
    return ClientEmailKind.CONFIRMED;
  }
  return clientRelevantChange(before, after) ? ClientEmailKind.UPDATED : null;
}

interface TripForRecipients {
  client: { email: string | null };
  pocEmail: string | null;
}

/** Every address this booking's client emails go to. */
export function clientRecipients(trip: TripForRecipients): string[] {
  return confirmationRecipients(trip.client.email, trip.pocEmail);
}

/**
 * Who an edit adds to a booking already confirmed to the others (a POC just
 * picked): they were never told about it, so they get the confirmation, not
 * the update.
 */
export function newClientRecipients(
  before: TripForRecipients,
  after: TripForRecipients & {
    emailConfirmation: boolean;
    clientConfirmationSentAt: Date | null;
    assignmentCancelled: boolean;
  },
): string[] {
  if (
    !after.emailConfirmation ||
    !after.clientConfirmationSentAt ||
    after.assignmentCancelled
  ) {
    return [];
  }
  const known = confirmationRecipients(after.client.email, before.pocEmail);
  return clientRecipients(after).filter((to) => !known.includes(to));
}

interface TripForClientEmail extends TripForTravelInfo {
  ref: string;
  pickupAt: Date;
  timezone: string | null;
  passengerName: string;
  sticker?: string | null;
  vehicleType: { name: string } | null;
  pickupLocation: string;
  dropoffLocation: string | null;
}

export interface ClientEmail {
  subject: string;
  text: string;
  html: string;
}

/** Subject = the trip ref, the sticker of an Event booking (plus "Updated" / "Cancelled"), a short message and the tracking link. */
export function buildClientEmail(
  kind: ClientEmailKind,
  trip: TripForClientEmail,
  trackUrl: string | null,
  companyName: string | null,
  eta: ClientEta | null = null,
): ClientEmail {
  const when = DateTime.fromJSDate(trip.pickupAt, {
    zone: trip.timezone ?? 'UTC',
  });
  const date = `${when.toFormat('dd/MM/yyyy')} at ${when.toFormat('HH:mm')}`;
  const about = trip.sticker
    ? `${trip.ref} – Sticker ${trip.sticker}`
    : trip.ref;
  const subject =
    kind === ClientEmailKind.CONFIRMED
      ? about
      : `${about} – ${kind === ClientEmailKind.UPDATED ? 'Updated' : 'Cancelled'}`;
  const intro =
    kind === ClientEmailKind.CONFIRMED
      ? `Your booking ${trip.ref} for ${trip.passengerName} on ${date} is confirmed.`
      : kind === ClientEmailKind.UPDATED
        ? `Your booking ${trip.ref} for ${trip.passengerName} has been updated. It is now scheduled on ${date}.`
        : `Your booking ${trip.ref} for ${trip.passengerName} on ${date} has been cancelled.`;
  const route = trip.dropoffLocation
    ? `${trip.pickupLocation} → ${trip.dropoffLocation}`
    : trip.pickupLocation;
  const signature = companyName
    ? `The ${companyName} dispatch team`
    : 'The dispatch team';
  const travel = travelInfo(trip);
  const withLink = kind !== ClientEmailKind.CANCELLED && trackUrl;
  // A cancelled trip has nothing to arrive at.
  const shownEta = kind === ClientEmailKind.CANCELLED ? null : eta;
  const validity = `This link stays active until ${CLIENT_TRACK_GRACE_HOURS} hours after the end of the service.`;

  const text = [
    'Hello,',
    '',
    intro,
    ...(trip.sticker ? [`Sticker: ${trip.sticker}`] : []),
    ...(trip.vehicleType ? [`Vehicle type: ${trip.vehicleType.name}`] : []),
    route,
    ...travelInfoText(travel),
    ...(shownEta ? [`${shownEta.label}: ${shownEta.value}`] : []),
    ...(withLink
      ? ['', 'You can follow the trip live here:', trackUrl, validity]
      : []),
    '',
    'Kind regards,',
    signature,
  ].join('\n');

  const p = (s: string) => `<p style="margin:0 0 12px">${s}</p>`;
  const html = [
    '<div style="font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#18212b;max-width:560px">',
    p('Hello,'),
    p(escapeHtml(intro)),
    ...(trip.sticker ? [p(`Sticker: <b>${escapeHtml(trip.sticker)}</b>`)] : []),
    ...(trip.vehicleType
      ? [p(`Vehicle type: <b>${escapeHtml(trip.vehicleType.name)}</b>`)]
      : []),
    p(`<span style="color:#5f6b78">${escapeHtml(route)}</span>`),
    travelInfoHtml(travel),
    ...(shownEta
      ? [
          `<p style="margin:0 0 12px;background:#eef6f0;border:1px solid #cfe6d6;border-radius:8px;padding:8px 10px">${escapeHtml(shownEta.label)}:<br><b>${escapeHtml(shownEta.value)}</b></p>`,
        ]
      : []),
    ...(withLink
      ? [
          p('You can follow the trip live with the link below:'),
          `<p style="margin:4px 0 14px"><a href="${escapeHtml(trackUrl)}" style="display:inline-block;background:${BRAND.grey};color:#ffffff;text-decoration:none;font-weight:600;padding:11px 18px;border-radius:9px">Track this trip</a></p>`,
          `<p style="margin:0 0 12px;font-size:13px;color:#5f6b78">${escapeHtml(validity)}</p>`,
        ]
      : []),
    p(`Kind regards,<br>${escapeHtml(signature)}`),
    '</div>',
  ].join('\n');

  return { subject, text, html };
}
