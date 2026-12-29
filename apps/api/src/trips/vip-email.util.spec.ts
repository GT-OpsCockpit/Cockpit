import {
  buildVipCancellationEmail,
  buildVipEmail,
  vipDirection,
  vipDriverNote,
  withVipNote,
  type TripForVipEmail,
} from './vip-email.util';

const TRIP: TripForVipEmail = {
  ref: 'R-ACME-26-0042',
  pickupAt: new Date('2026-12-10T08:30:00.000Z'),
  timezone: 'Europe/Paris',
  pickupLocation: 'Aéroport Paris-Charles de Gaulle',
  dropoffLocation: 'Hôtel Plaza Athénée, Paris',
  pickupIata: 'CDG',
  dropoffIata: null,
  passengerName: 'Alice Martin',
  paxCount: 3,
  vehicleType: { name: 'Van' },
  luggageCount: 5,
  flightNumber: 'AF1234',
  nameboard: 'ALICE MARTIN',
};

const PROVIDER = {
  name: 'Paris VIP Services',
  email: 'contact@parisvip.fr',
  airports: ['CDG', 'ORY'],
};

describe('buildVipEmail', () => {
  const draft = buildVipEmail(TRIP, PROVIDER, {
    companyName: 'GT-Ops',
    hasNameboardFile: true,
  });

  it('is addressed to the provider, under the booking ref and the airport', () => {
    expect(draft.to).toBe('contact@parisvip.fr');
    expect(draft.subject).toBe('VIP MEET & GREET - R-ACME-26-0042 - CDG');
  });

  it('carries the date, time, flight, lead passenger, people and bags', () => {
    expect(draft.body).toContain('Service: Arrival - CDG');
    expect(draft.body).toContain('Service date: 10/12/2026');
    expect(draft.body).toContain('Pickup time: 09:30 (09:30 AM)');
    expect(draft.body).toContain('Flight: AF1234');
    expect(draft.body).toContain('Lead passenger: Alice Martin');
    expect(draft.body).toContain('Number of passengers: 3');
    expect(draft.body).toContain('Number of bags: 5');
    expect(draft.body).toContain('Vehicle type: Van');
  });

  it('asks for the validation, and for the meeting point only on a departure', () => {
    expect(draft.body).toContain('validation link');
    expect(draft.body).toContain('contact number on the day is welcome');
    expect(draft.body).not.toContain(
      'meeting point at the airport is required',
    );
    const departure = buildVipEmail(
      { ...TRIP, pickupIata: null, dropoffIata: 'CDG' },
      PROVIDER,
      {
        companyName: null,
        hasNameboardFile: false,
      },
    );
    expect(departure.body).toContain(
      'meeting point at the airport is required',
    );
  });

  it('says the welcome board is attached when a file goes with it', () => {
    expect(draft.body).toContain(
      'The welcome board is attached to this email.',
    );
  });

  it('falls back to the typed nameboard when there is no file, and says nothing when there is neither', () => {
    const typed = buildVipEmail(TRIP, PROVIDER, {
      companyName: null,
      hasNameboardFile: false,
    });
    expect(typed.body).toContain('Nameboard: ALICE MARTIN');
    expect(typed.body).toContain('the dispatch team');
    const none = buildVipEmail({ ...TRIP, nameboard: null }, PROVIDER, {
      companyName: null,
      hasNameboardFile: false,
    });
    expect(none.body).not.toContain('Nameboard');
    expect(none.body).not.toContain('attached');
  });

  it('shows a dash for what is not on file', () => {
    const bare = buildVipEmail(
      { ...TRIP, flightNumber: null, paxCount: null, luggageCount: null },
      PROVIDER,
      { companyName: null, hasNameboardFile: false },
    );
    expect(bare.body).toContain('Flight: —');
    expect(bare.body).toContain('Number of passengers: —');
    expect(bare.body).toContain('Number of bags: —');
  });
});

describe('vipDirection', () => {
  it('is an arrival for a pickup at a served airport, a departure for a drop-off at one', () => {
    expect(
      vipDirection({ pickupIata: 'cdg', dropoffIata: null }, ['CDG']),
    ).toEqual({ kind: 'Arrival', airport: 'CDG' });
    expect(
      vipDirection({ pickupIata: null, dropoffIata: 'ORY' }, ['CDG', 'ORY']),
    ).toEqual({
      kind: 'Departure',
      airport: 'ORY',
    });
  });

  it('is unknown when neither end is an airport the provider serves', () => {
    expect(
      vipDirection({ pickupIata: 'NCE', dropoffIata: null }, ['CDG']),
    ).toBeNull();
  });
});

describe('driver Info note', () => {
  it('names the direction, then the meeting point and contact once validated', () => {
    expect(vipDriverNote('Arrival')).toBe('Meet & Greet Service - Arrival');
    expect(
      vipDriverNote('Departure', {
        meetingPoint: 'Hall 2F',
        phone: '+33612345678',
      }),
    ).toBe(
      'Meet & Greet Service - Departure - Meeting point: Hall 2F - On-site contact: +33612345678',
    );
    expect(vipDriverNote('Arrival', null, '+33 4 93 00 00 00')).toBe(
      'Meet & Greet Service - Arrival - Provider phone: +33 4 93 00 00 00',
    );
  });

  it('adds the line to the existing Info, replaces it, and removes it', () => {
    const first = withVipNote('Child seat', vipDriverNote('Arrival'));
    expect(first).toBe('Child seat\nMeet & Greet Service - Arrival');
    const validated = withVipNote(
      first,
      vipDriverNote('Arrival', { meetingPoint: 'Hall 2F', phone: '+33 6' }),
    );
    expect(validated).toBe(
      'Child seat\nMeet & Greet Service - Arrival - Meeting point: Hall 2F - On-site contact: +33 6',
    );
    expect(withVipNote(validated, null)).toBe('Child seat');
    expect(withVipNote(null, vipDriverNote('Departure'))).toBe(
      'Meet & Greet Service - Departure',
    );
    expect(withVipNote('Meet & Greet Service - Arrival', null)).toBeNull();
  });
});

describe('buildVipCancellationEmail', () => {
  it('names the cancelled service, and asks for nothing to validate', () => {
    const draft = buildVipCancellationEmail(TRIP, PROVIDER, 'GT-Ops');
    expect(draft.to).toBe('contact@parisvip.fr');
    expect(draft.subject).toBe(
      'CANCELLED - VIP MEET & GREET - R-ACME-26-0042 - CDG',
    );
    expect(draft.body).toContain('CANCELLED');
    expect(draft.body).toContain('Service: Arrival - CDG');
    expect(draft.body).toContain('Service date: 10/12/2026');
    expect(draft.body).toContain('Pickup time: 09:30');
    expect(draft.body).toContain('Flight: AF1234');
    expect(draft.body).toContain('Lead passenger: Alice Martin');
    expect(draft.body).not.toContain('validation link');
    expect(draft.body).toContain('GT-Ops');
  });
});
