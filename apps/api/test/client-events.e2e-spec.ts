import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './utils/test-app';
import { resetDatabase, TEST_ADMIN } from './utils/reset-db';
import { loginAs } from './utils/auth';
import { PrismaService } from '../src/prisma/prisma.service';

interface EventBody {
  id: string;
  ref: string;
  name: string;
  validatedAt: string | null;
  client: { ref: string; name: string };
  places: { id: string; countryCode: string; area: string }[];
}
interface TripBody {
  ref: string;
  sticker: string | null;
  client: { ref: string };
  event: { ref: string; name: string } | null;
}

const DISPATCHER = {
  email: 'dispatcher@test.local',
  password: 'dispatcher-password',
};
const YY = String(new Date().getFullYear()).slice(-2);
const MONACO = {
  countryCode: 'MC',
  area: 'Monaco',
  startDate: '2099-06-01',
  endDate: '2099-06-03',
};
const MILAN = {
  countryCode: 'IT',
  area: 'Milan',
  startDate: '2099-06-04',
  endDate: '2099-06-06',
};
const OVER = { ...MONACO, startDate: '2026-01-10', endDate: '2026-01-12' };
const BASE_TRIP = {
  countryCode: 'MC',
  area: 'Monaco',
  pickupAt: '2026-01-11T14:30:00.000Z',
  pickupLocation: 'Hotel de Paris',
  dropoffLocation: 'Yacht Club',
  service: 'TSF',
  passengerName: 'John Passenger',
  priceEur: 100,
};

// docs/feature-requests/client-events.md
describe('Client events (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let cookie: string;
  let client: string;

  beforeAll(async () => {
    ({ app } = await createTestApp());
    prisma = app.get(PrismaService);
  });
  beforeEach(async () => {
    await resetDatabase(prisma);
    cookie = await loginAs(app, TEST_ADMIN.email, TEST_ADMIN.password);
    client = await createClient('Luxe Agency');
  });
  afterAll(async () => {
    await app.close();
  });

  const server = () => app.getHttpServer() as Parameters<typeof request>[0];
  const get = (path: string) =>
    request(server()).get(`/api/${path}`).set('Cookie', cookie);
  const post = (path: string, body: object = {}) =>
    request(server()).post(`/api/${path}`).set('Cookie', cookie).send(body);
  const put = (path: string, body: object) =>
    request(server()).put(`/api/${path}`).set('Cookie', cookie).send(body);
  const del = (path: string) =>
    request(server()).delete(`/api/${path}`).set('Cookie', cookie);

  async function createClient(company: string): Promise<string> {
    const res = await post('clients', {
      clientType: 'COMPANY',
      company,
      pocPhone: '+33611111111',
    }).expect(201);
    return (res.body as { ref: string }).ref;
  }
  async function createEvent(over: object = {}): Promise<EventBody> {
    const res = await post('client-events', {
      clientRef: client,
      name: 'Gala',
      places: [MONACO],
      ...over,
    }).expect(201);
    return res.body as EventBody;
  }
  async function createTrip(over: object = {}): Promise<TripBody> {
    const res = await post('trips', {
      ...BASE_TRIP,
      clientRef: client,
      ...over,
    }).expect(201);
    return res.body as TripBody;
  }
  const listed = async (query: string) =>
    ((await get(`trips?${query}`).expect(200)).body as TripBody[]).map(
      (t) => t.ref,
    );
  const complete = async (ref: string) => {
    const trip = await prisma.trip.findUniqueOrThrow({ where: { ref } });
    await prisma.tripStep.create({
      data: { tripId: trip.id, step: 'DROPPED' },
    });
  };

  it('no longer takes Events as an account type', async () => {
    await post('clients', { clientType: 'EVENT', company: 'Gala' }).expect(400);
  });

  it('counts the events of each client apart, with several places each', async () => {
    const first = await createEvent({ places: [MILAN, MONACO] });
    expect(first.ref).toBe(`${client}-E001`);
    expect(first.client).toMatchObject({ ref: client, name: 'Luxe Agency' });
    expect(first.places.map((p) => p.area)).toEqual(['Milan', 'Monaco']);
    expect((await createEvent({ name: 'Second' })).ref).toBe(`${client}-E002`);
    client = await createClient('Other Agency');
    expect((await createEvent()).ref).toBe(`${client}-E001`);
  });

  it('refuses an event without a place, or a place that ends before it starts', async () => {
    const body = { clientRef: client, name: 'Gala' };
    await post('client-events', { ...body, places: [] }).expect(400);
    await post('client-events', {
      ...body,
      places: [{ ...MONACO, endDate: '2099-05-01' }],
    }).expect(400);
    await post('client-events', {
      ...body,
      clientRef: 'CC999',
      places: [MONACO],
    }).expect(400);
  });

  it('keeps a start date in the past for an Admin', async () => {
    await post('users', {
      ...DISPATCHER,
      role: 'DISPATCHER',
      firstName: 'Dana',
      lastName: 'Dispatcher',
      phone: '+33600000010',
    }).expect(201);
    cookie = await loginAs(app, DISPATCHER.email, DISPATCHER.password);
    await post('client-events', {
      clientRef: client,
      name: 'Gala',
      places: [MONACO, OVER],
    }).expect(403);
    const event = await createEvent();
    await put(`client-events/${event.ref}`, {
      name: 'Gala',
      places: [OVER],
    }).expect(403);
  });

  it('numbers the bookings of each event from 1, apart from the client’s own', async () => {
    const one = await createEvent({ places: [OVER] });
    const two = await createEvent({ name: 'Second', places: [OVER] });
    const first = await createTrip({ eventRef: one.ref, sticker: 'A1' });
    expect(first.ref).toBe(`R-${client}-E001-${YY}-1`);
    expect(first.event).toMatchObject({ ref: one.ref, name: 'Gala' });
    expect(first.sticker).toBe('A1');
    expect((await createTrip({ eventRef: one.ref })).ref).toBe(
      `R-${client}-E001-${YY}-2`,
    );
    expect((await createTrip({ eventRef: two.ref })).ref).toBe(
      `R-${client}-E002-${YY}-1`,
    );
    const daily = await createTrip({ sticker: 'A1' });
    expect(daily.ref).toBe(`R-${client}-${YY}-1`);
    expect(daily.sticker).toBeNull();

    expect(await listed('period=all&category=daily')).toEqual([daily.ref]);
    expect(await listed('period=all&category=event')).toHaveLength(3);
    expect(await listed(`period=all&category=all&eventRef=${two.ref}`)).toEqual(
      [`R-${client}-E002-${YY}-1`],
    );
  });

  it('refuses a booking on another client’s event', async () => {
    const event = await createEvent({ places: [OVER] });
    const other = await createClient('Other Agency');
    await post('trips', {
      ...BASE_TRIP,
      clientRef: other,
      eventRef: event.ref,
    }).expect(400);
  });

  it('renumbers a booking moved in or out of an event, and leaves it alone otherwise', async () => {
    const event = await createEvent({ places: [OVER] });
    const trip = await createTrip();
    const move = async (ref: string, over: object) =>
      (
        (
          await put(`trips/${ref}`, {
            ...BASE_TRIP,
            clientRef: client,
            ...over,
          }).expect(200)
        ).body as { trip: TripBody }
      ).trip;
    const moved = await move(trip.ref, { eventRef: event.ref });
    expect(moved.ref).toBe(`R-${client}-E001-${YY}-1`);
    // Not stated: unchanged.
    expect((await move(moved.ref, {})).event?.ref).toBe(event.ref);
    const out = await move(moved.ref, { eventRef: '' });
    expect(out.event).toBeNull();
    expect(out.ref).toBe(`R-${client}-${YY}-1`);
  });

  it('holds the bookings of an event back from Invoicing until it is over and validated', async () => {
    const event = await createEvent({ places: [OVER] });
    const trip = await createTrip({ eventRef: event.ref });
    const daily = await createTrip();
    await complete(trip.ref);
    await complete(daily.ref);
    const pending = () => listed('period=all&category=all&unbilled=true');
    expect(await pending()).toEqual([daily.ref]);
    await post('invoices', {
      clientRef: client,
      tripRefs: [trip.ref],
    }).expect(400);

    const validated = (
      await post(`client-events/${event.ref}/validate`).expect(201)
    ).body as EventBody;
    expect(validated.validatedAt).not.toBeNull();
    expect((await pending()).sort()).toEqual([trip.ref, daily.ref].sort());
    // Closed: no booking slips in unseen.
    await post('trips', {
      ...BASE_TRIP,
      clientRef: client,
      eventRef: event.ref,
    }).expect(400);

    await post(`client-events/${event.ref}/reopen`).expect(201);
    expect(await pending()).toEqual([daily.ref]);

    await post(`client-events/${event.ref}/validate`).expect(201);
    const invoice = await post('invoices', {
      clientRef: client,
      tripRefs: [trip.ref],
    }).expect(201);
    expect(invoice.body).toMatchObject({
      isEvent: true,
      trips: [{ trip: { event: { name: 'Gala' } } }],
      client: { ref: client },
    });
    await post(`client-events/${event.ref}/reopen`).expect(400);
  });

  it('cannot be validated before its last place is over', async () => {
    const event = await createEvent({ places: [OVER, MILAN] });
    await post(`client-events/${event.ref}/validate`).expect(400);
  });

  it('lists what is to validate, and finds an event by name, client or place', async () => {
    const over = await createEvent({ name: 'Yacht Show', places: [OVER] });
    const next = await createEvent({ name: 'Gala', places: [OVER, MILAN] });
    const refs = async (query: string) =>
      (
        (await get(`client-events?${query}`).expect(200)).body as {
          data: EventBody[];
        }
      ).data.map((e) => e.ref);
    expect(await refs('status=to-validate')).toEqual([over.ref]);
    expect(await refs('search=yacht')).toEqual([over.ref]);
    expect((await refs('search=luxe')).sort()).toEqual([over.ref, next.ref]);
    expect(await refs('notEnded=true')).toEqual([next.ref]);
    expect(await refs(`clientRef=${client}&status=open`)).toHaveLength(2);
    expect(await refs('clientRef=CC999')).toEqual([]);
    expect(await refs('status=validated')).toEqual([]);
    await post(`client-events/${over.ref}/validate`).expect(201);
    expect(await refs('status=validated')).toEqual([over.ref]);
    expect(await refs('status=open')).toEqual([next.ref]);
    expect(await refs('countryCode=IT&area=%20milan%20&notEnded=true')).toEqual(
      [next.ref],
    );
    // The place itself is over, although the event goes on elsewhere.
    expect(await refs('countryCode=MC&area=Monaco&notEnded=true')).toEqual([]);
  });

  it('edits the name and the places, keeping those that stay', async () => {
    const event = await createEvent({ places: [MONACO, MILAN] });
    const res = await put(`client-events/${event.ref}`, {
      name: 'Gala 2',
      places: [{ id: event.places[1].id, ...MILAN, area: 'Como' }],
    }).expect(200);
    const edited = res.body as EventBody;
    expect(edited.name).toBe('Gala 2');
    expect(edited.places).toMatchObject([
      { id: event.places[1].id, area: 'Como' },
    ]);
  });

  it('is deleted only without bookings, and its number is not given again', async () => {
    const event = await createEvent({ places: [OVER] });
    const trip = await createTrip({ eventRef: event.ref });
    await del(`client-events/${event.ref}`).expect(400);
    await del(`clients/${client}`).expect(400);
    await post(`trips/${trip.ref}/cancel-assignment`, {
      cancellationFee: 'FREE',
    }).expect(201);
    await del(`client-events/${event.ref}`).expect(200);
    expect((await createEvent()).ref).toBe(`${client}-E002`);
  });

  describe('its drivers', () => {
    const driver = (eventRef: string, over: object = {}) => ({
      countryCode: 'MC',
      area: 'Monaco',
      firstName: 'Paul',
      lastName: 'Martin',
      phone: '+33612000001',
      company: 'Crew',
      email: 'paul@example.com',
      eventsOnly: true,
      eventCountry: 'MC',
      eventArea: 'Monaco',
      eventRef,
      ...over,
    });

    it('are linked to the place where they are based', async () => {
      const event = await createEvent({ places: [MILAN, MONACO] });
      const res = await post('drivers', driver(event.ref)).expect(201);
      expect(res.body).toMatchObject({
        eventPlace: { id: event.places[1].id, event: { ref: event.ref } },
      });
      await post(
        'drivers',
        driver(event.ref, {
          phone: '+33612000002',
          area: 'Nice',
          eventArea: 'Nice',
        }),
      ).expect(400);
      // Still needed there.
      await put(`client-events/${event.ref}`, {
        name: 'Gala',
        places: [{ id: event.places[0].id, ...MILAN }],
      }).expect(400);
      await del(`client-events/${event.ref}`).expect(400);
    });

    it('are offered again to the next event at the same place', async () => {
      const last = await createEvent();
      const paul = (await post('drivers', driver(last.ref)).expect(201))
        .body as { ref: string };
      const next = await createEvent({
        name: 'Next',
        places: [
          MILAN,
          { ...MONACO, startDate: '2099-08-01', endDate: '2099-08-02' },
        ],
      });
      const offered = (
        await get(`client-events/${next.ref}/reactivation-candidates`).expect(
          200,
        )
      ).body as { drivers: { ref: string; previousEventName: string }[] };
      expect(offered.drivers).toMatchObject([
        { ref: paul.ref, previousEventName: 'Gala' },
      ]);
      await post(`client-events/${next.ref}/reactivate`, {
        driverRefs: [paul.ref],
      }).expect(201);
      const reread = (await get(`drivers?search=${paul.ref}`).expect(200))
        .body as { data: { eventPlace: { id: string } }[] };
      expect(reread.data[0].eventPlace.id).toBe(next.places[1].id);
    });

    it('are not offered while their event goes on, elsewhere, or to their own event', async () => {
      const last = await createEvent({ name: 'Last year' });
      const paul = (await post('drivers', driver(last.ref)).expect(201))
        .body as { ref: string };
      const offered = async (ref: string) =>
        (
          (
            await get(`client-events/${ref}/reactivation-candidates`).expect(
              200,
            )
          ).body as { drivers: { ref: string }[] }
        ).drivers.map((d) => d.ref);
      const here = await createEvent({ name: 'This year' });
      const elsewhere = await createEvent({ name: 'Milan', places: [MILAN] });
      expect(await offered(here.ref)).toEqual([paul.ref]);
      expect(await offered(elsewhere.ref)).toEqual([]);
      expect(await offered(last.ref)).toEqual([]);

      // Running now: busy there, so neither offered nor accepted.
      await put(`client-events/${last.ref}`, {
        name: 'Last year',
        places: [{ ...MONACO, id: last.places[0].id, startDate: '2026-01-01' }],
      }).expect(200);
      expect(await offered(here.ref)).toEqual([]);
      await post(`client-events/${here.ref}/reactivate`, {
        driverRefs: [paul.ref],
      }).expect(400);
    });
  });
});
