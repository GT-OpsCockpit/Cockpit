import { BRAND } from '../common/mailer/brand';
import {
  buildClientEmail,
  clientEmailAfterEdit,
  clientRelevantChange,
  clientTrackExpiresAt,
  ClientEmailKind,
  newClientTrackToken,
} from './client-confirmation.util';

const HOUR = 3_600_000;

describe('newClientTrackToken', () => {
  it('is long, random and URL-safe', () => {
    const a = newClientTrackToken();
    const b = newClientTrackToken();
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(a).not.toBe(b);
  });
});

describe('clientTrackExpiresAt', () => {
  const pickupAt = new Date('2026-12-11T10:00:00Z');

  it('runs 72 h from the "Dropped off" time', () => {
    const droppedAt = new Date('2026-12-11T11:30:00Z');
    expect(
      clientTrackExpiresAt({
        pickupAt,
        hours: null,
        steps: [{ step: 'DROPPED', occurredAt: droppedAt }],
      }).getTime(),
    ).toBe(droppedAt.getTime() + 72 * HOUR);
  });

  it('falls back on the pickup time plus the hours booked when never dropped off', () => {
    expect(
      clientTrackExpiresAt({ pickupAt, hours: 4, steps: [] }).getTime(),
    ).toBe(pickupAt.getTime() + (4 + 72) * HOUR);
    expect(
      clientTrackExpiresAt({
        pickupAt,
        hours: null,
        steps: [{ step: 'ONBOARD', occurredAt: pickupAt }],
      }).getTime(),
    ).toBe(pickupAt.getTime() + 72 * HOUR);
  });
});

describe('clientRelevantChange', () => {
  const base = {
    pickupAt: new Date('2026-12-11T10:00:00Z'),
    pickupLocation: 'Nice Airport T2',
    dropoffLocation: 'Hôtel Negresco',
    service: 'TSF',
    paxCount: 2,
    passengerName: 'Roland Degoumois',
    vehicleType: { name: 'First' },
  };

  it('ignores an identical booking', () => {
    expect(clientRelevantChange(base, { ...base })).toBe(false);
  });

  it.each([
    ['pickupAt', { pickupAt: new Date('2026-12-11T11:00:00Z') }],
    ['pickupLocation', { pickupLocation: 'Nice Airport T1' }],
    ['dropoffLocation', { dropoffLocation: null }],
    ['service', { service: 'ASD' }],
    ['paxCount', { paxCount: 3 }],
    ['passengerName', { passengerName: 'Anna Keller' }],
    ['vehicleType', { vehicleType: { name: 'Van' } }],
  ])('spots a change of %s', (_field, change) => {
    expect(clientRelevantChange(base, { ...base, ...change })).toBe(true);
  });
});

it('counts a new sticker as a change the client is told', () => {
  const base = {
    pickupAt: new Date('2026-12-11T10:00:00Z'),
    pickupLocation: 'A',
    dropoffLocation: 'B',
    service: 'TSF',
    paxCount: 2,
    passengerName: 'P',
    vehicleType: null,
  };
  expect(clientRelevantChange(base, { ...base, sticker: 'A12' })).toBe(true);
  expect(clientRelevantChange(base, { ...base, sticker: null })).toBe(false);
});

describe('clientEmailAfterEdit', () => {
  const sent = {
    pickupAt: new Date('2026-12-11T10:00:00Z'),
    pickupLocation: 'Nice Airport T2',
    dropoffLocation: 'Hôtel Negresco',
    service: 'TSF',
    paxCount: 2,
    passengerName: 'Roland Degoumois',
    vehicleType: { name: 'First' },
    emailConfirmation: true,
    clientConfirmationSentAt: new Date('2026-12-01T09:00:00Z'),
    assignmentCancelled: false,
  };

  it('sends nothing while the box is unticked', () => {
    expect(
      clientEmailAfterEdit(sent, { ...sent, emailConfirmation: false }),
    ).toBeNull();
  });

  it('confirms the booking when no confirmation went out yet', () => {
    expect(
      clientEmailAfterEdit(sent, { ...sent, clientConfirmationSentAt: null }),
    ).toBe(ClientEmailKind.CONFIRMED);
  });

  it('confirms it again when a cancelled booking is back on', () => {
    expect(
      clientEmailAfterEdit({ ...sent, assignmentCancelled: true }, sent),
    ).toBe(ClientEmailKind.CONFIRMED);
  });

  it('sends an update for a change the client was told about, nothing otherwise', () => {
    expect(clientEmailAfterEdit(sent, { ...sent, paxCount: 3 })).toBe(
      ClientEmailKind.UPDATED,
    );
    expect(clientEmailAfterEdit(sent, { ...sent })).toBeNull();
  });
});

describe('buildClientEmail', () => {
  const trip = {
    ref: 'R-CC1-26-31',
    pickupAt: new Date('2026-12-11T10:52:00Z'),
    timezone: 'Europe/Paris',
    passengerName: 'Roland <Degoumois>',
    vehicleType: null,
    pickupLocation: 'Nice Airport T2',
    dropoffLocation: 'Hôtel Negresco',
    pickupIata: null,
    dropoffIata: null,
    flightNumber: null,
    tailNbr: null,
    fboAddress: null,
    trainNumber: null,
    trainObservation: null,
  };
  const url = 'https://cockpit.example/track/abc';

  it('tells the vehicle type booked, when one was', () => {
    const email = (vehicleType: { name: string } | null) =>
      buildClientEmail(
        ClientEmailKind.CONFIRMED,
        { ...trip, vehicleType },
        url,
        null,
      );
    expect(email({ name: 'V<Class' }).text).toContain('Vehicle type: V<Class');
    expect(email({ name: 'V<Class' }).html).toContain(
      'Vehicle type: <b>V&lt;Class</b>',
    );
    expect(email(null).text).not.toContain('Vehicle type');
  });

  // docs/feature-requests/event-sticker.md
  it('names the sticker in the subject and in the message', () => {
    const email = (kind: ClientEmailKind) =>
      buildClientEmail(kind, { ...trip, sticker: '<A12>' }, url, null);
    const confirmed = email(ClientEmailKind.CONFIRMED);
    expect(confirmed.subject).toBe('R-CC1-26-31 – Sticker <A12>');
    expect(confirmed.text).toContain('Sticker: <A12>');
    expect(confirmed.html).toContain('Sticker: <b>&lt;A12&gt;</b>');
    expect(email(ClientEmailKind.UPDATED).subject).toBe(
      'R-CC1-26-31 – Sticker <A12> – Updated',
    );
  });

  // Same block as the tracking page (travel-info-on-tracking-links.md).
  it('tells the client which flight the trip meets, under the route', () => {
    const email = buildClientEmail(
      ClientEmailKind.CONFIRMED,
      {
        ...trip,
        pickupIata: 'NCE',
        tailNbr: 'F-HXYZ',
        fboAddress: 'Signature, Nice',
      },
      url,
      null,
    );
    const lines = email.text.split('\n');
    const route = lines.indexOf('Nice Airport T2 → Hôtel Negresco');
    expect(lines[route + 1]).toBe('✈ Arrival · Private jet: NCE · Tail F-HXYZ');
    expect(lines[route + 2]).toBe('FBO: Signature, Nice');
    expect(email.html).toContain('NCE · Tail F-HXYZ');
    expect(email.html).toContain('border-left:3px solid #dfbd69');
  });

  // docs/feature-requests/client-eta.md
  it('gives the ETA under the route and the flight', () => {
    const eta = {
      label: 'ETA at destination',
      value: '15:40 local time (09:40 New York time)',
    };
    const email = buildClientEmail(
      ClientEmailKind.UPDATED,
      { ...trip, pickupIata: 'NCE', flightNumber: 'AF 7700' },
      url,
      null,
      eta,
    );
    const lines = email.text.split('\n');
    const flight = lines.indexOf('✈ Arrival · Flight: NCE · AF 7700');
    expect(lines[flight + 1]).toBe(
      'ETA at destination: 15:40 local time (09:40 New York time)',
    );
    expect(email.html).toContain('ETA at destination');
    expect(email.html).toContain('15:40 local time (09:40 New York time)');
  });

  it('gives no ETA with a cancellation, nor without an estimate', () => {
    const eta = { label: 'ETA at destination', value: '15:40 local time' };
    expect(
      buildClientEmail(ClientEmailKind.CANCELLED, trip, url, null, eta).text,
    ).not.toContain('ETA');
    expect(
      buildClientEmail(ClientEmailKind.CONFIRMED, trip, url, null, null).text,
    ).not.toContain('ETA');
  });

  it('adds no flight block off an airport or a train', () => {
    const email = buildClientEmail(ClientEmailKind.CONFIRMED, trip, url, null);
    expect(email.text).not.toContain('✈');
    expect(email.html).not.toContain('#dfbd69');
  });

  it('uses the ref as the subject and carries the link, in local time', () => {
    const email = buildClientEmail(
      ClientEmailKind.CONFIRMED,
      trip,
      url,
      'GT Ops',
    );
    expect(email.subject).toBe('R-CC1-26-31');
    expect(email.text).toContain('11/12/2026 at 11:52');
    expect(email.text).toContain(url);
    expect(email.html).toContain(`href="${url}"`);
    // Cockpit grey, like every non-decision button (branded-emails.md).
    expect(email.html).toContain(`background:${BRAND.grey};color:#ffffff`);
    expect(email.text).toContain('72 hours after the end of the service');
    expect(email.text).toContain('The GT Ops dispatch team');
  });

  it('escapes what was typed into the booking', () => {
    const email = buildClientEmail(ClientEmailKind.CONFIRMED, trip, url, null);
    expect(email.html).toContain('Roland &lt;Degoumois&gt;');
    expect(email.html).not.toContain('<Degoumois>');
  });

  it('flags updates in the subject and keeps the link', () => {
    const email = buildClientEmail(ClientEmailKind.UPDATED, trip, url, null);
    expect(email.subject).toBe('R-CC1-26-31 – Updated');
    expect(email.text).toContain(url);
  });

  it('sends no link with a cancellation', () => {
    const email = buildClientEmail(ClientEmailKind.CANCELLED, trip, url, null);
    expect(email.subject).toBe('R-CC1-26-31 – Cancelled');
    expect(email.text).toContain('has been cancelled');
    expect(email.text).not.toContain(url);
    expect(email.html).not.toContain(url);
  });
});
