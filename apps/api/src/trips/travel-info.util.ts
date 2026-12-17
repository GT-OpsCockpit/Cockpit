import { BRAND } from '../common/mailer/brand';
import { escapeHtml } from './partner-link.util';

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
      // Airport first, then the flight or tail (Julien's call).
      main: [pickupIata || dropoffIata, flight || (tail && `Tail ${tail}`)]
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

/** The block as plain-text lines, for the emails: "<label>: <main>", then the detail. */
export function travelInfoText(info: TravelInfo | null): string[] {
  if (!info) return [];
  const head = info.main ? `${info.label}: ${info.main}` : info.label;
  return info.detail ? [head, info.detail] : [head];
}

/**
 * The block as the gold-edged box, inline-styled so an email client draws it
 * too — the client email and the partner tracking page share it.
 */
export function travelInfoHtml(info: TravelInfo | null): string {
  if (!info) return '';
  const line = (style: string, text: string) =>
    `<div style="${style}">${escapeHtml(text)}</div>`;
  return [
    `<div style="margin:8px 0 12px;border:1px solid #ecdcae;border-left:3px solid ${BRAND.gold};background:#fbf6e8;border-radius:8px;padding:9px 11px">`,
    line(
      'font-size:11px;font-weight:bold;text-transform:uppercase;letter-spacing:.04em;color:#7a6224',
      info.label,
    ),
    info.main
      ? line(
          'font-size:15px;font-weight:bold;margin-top:2px;color:#111',
          info.main,
        )
      : '',
    info.detail
      ? line('font-size:13px;margin-top:2px;color:#444', info.detail)
      : '',
    '</div>',
  ].join('');
}
