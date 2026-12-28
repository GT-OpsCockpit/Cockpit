import { PARTNER_LINK_TEST_SECRET as SECRET } from './utils/partner-link-secret';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './utils/test-app';
import { driverPayload } from './utils/driver-payload';
import { resetDatabase, TEST_ADMIN } from './utils/reset-db';
import { loginAs } from './utils/auth';
import { PrismaService } from '../src/prisma/prisma.service';
import { signPartnerLink } from '../src/trips/partner-link.util';

// A GPS point with each step, positions during the mission, the Live map —
// see docs/feature-requests/driver-gps-tracking.md.

const HOUR = 3_600_000;
const MIN = 60_000;
const inMs = (ms: number) => new Date(Date.now() + ms).toISOString();
const NICE = { lat: 43.6584, lng: 7.2159 };
const MONACO = { lat: 43.7384, lng: 7.4246 };

interface LiveEntry {
  ref: string;
  driverName: string;
  step: string | null;
  mode: 'APP' | 'LINK';
  state: 'OK' | 'STALE' | 'OFF' | 'LINK';
  position: { lat: number; lng: number; at: string } | null;
}

describe('Driver GPS (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let cookie: string;

  beforeAll(async () => {
    ({ app } = await createTestApp());
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    cookie = await loginAs(app, TEST_ADMIN.email, TEST_ADMIN.password);
    clientRef = undefined;
  });

  afterAll(async () => {
    await app.close();
  });

  const server = () => app.getHttpServer() as Parameters<typeof request>[0];

  let clientRef: string | undefined;
  async function clientRefFor(): Promise<string> {
    if (!clientRef) {
      const client = await request(server())
        .post('/api/clients')
        .set('Cookie', cookie)
        .send({
          clientType: 'INDIVIDUAL',
          contactFirstName: 'Jane',
          contactLastName: 'Doe',
        })
        .expect(201);
      clientRef = (client.body as { ref: string }).ref;
    }
    return clientRef;
  }

  let phones = 0;
  const nextPhone = () => `+3362222${String(++phones).padStart(4, '0')}`;

  async function createDriver(email: string): Promise<string> {
    const res = await request(server())
      .post('/api/drivers')
      .set('Cookie', cookie)
      // A phone of their own: creating a driver with a phone already on file
      // returns that driver (DriversService.create).
      .send(driverPayload({ email, firstName: 'Julien', phone: nextPhone() }))
      .expect(201);
    return (res.body as { ref: string }).ref;
  }

  async function createTrip(
    assignee: Record<string, unknown>,
    pickupInMs = HOUR,
  ): Promise<string> {
    const res = await request(server())
      .post('/api/trips')
      .set('Cookie', cookie)
      .send({
        countryCode: 'FR',
        pickupLocation: 'Nice Airport',
        dropoffLocation: 'Monaco',
        service: 'TSF',
        passengerName: 'Olivia Smith',
        pickupAt: inMs(pickupInMs),
        clientRef: await clientRefFor(),
        ...assignee,
      })
      .expect(201);
    return (res.body as { ref: string }).ref;
  }

  /** An in-house driver signed in to the app, and a trip sent to them. */
  async function appTrip(
    pickupInMs = HOUR,
    email = 'julien.petit@example.com',
  ): Promise<{ ref: string; token: string }> {
    const driverRef = await createDriver(email);
    const ref = await createTrip({ driverRef }, pickupInMs);
    await request(server())
      .post(`/api/trips/${ref}/dispatch-driver`)
      .set('Cookie', cookie)
      .expect(201);
    const asked = await request(server())
      .post('/api/driver-auth/request-code')
      .send({ email });
    expect(asked.status).toBe(201);
    const verified = await request(server())
      .post('/api/driver-auth/verify')
      .send({ email, code: (asked.body as { devCode: string }).devCode })
      .expect(201);
    return { ref, token: (verified.body as { token: string }).token };
  }

  const step = (
    { ref, token }: { ref: string; token: string },
    body: Record<string, unknown>,
  ) =>
    request(server())
      .post(`/api/trips/${ref}/notify`)
      .set('Authorization', `Bearer ${token}`)
      .send(body);

  const sendPosition = (
    ref: string,
    token: string,
    body: Record<string, unknown>,
  ) =>
    request(server())
      .post(`/api/driver-app/trips/${ref}/position`)
      .set('Authorization', `Bearer ${token}`)
      .send(body);

  const staffSteps = (ref: string) =>
    prisma.tripStep.findMany({ where: { trip: { ref } } });

  const liveMap = async () =>
    (
      await request(server())
        .get('/api/live-map')
        .set('Cookie', cookie)
        .expect(200)
    ).body as LiveEntry[];

  const trail = async (ref: string) =>
    (
      await request(server())
        .get(`/api/trips/${ref}/positions`)
        .set('Cookie', cookie)
        .expect(200)
    ).body as { lat: number; lng: number; at: string }[];

  it('keeps the position sent with a step, and records a step without one as No GPS', async () => {
    const { ref, token } = await appTrip();
    await step({ ref, token }, { step: 'ACCEPTED', ...NICE }).expect(201);
    await step({ ref, token }, { step: 'ENROUTE' }).expect(201);

    const steps = await staffSteps(ref);
    expect(steps.find((s) => s.step === 'ACCEPTED')).toMatchObject(NICE);
    expect(steps.find((s) => s.step === 'ENROUTE')).toMatchObject({
      lat: null,
      lng: null,
    });
    await step({ ref, token }, { step: 'ARRIVED', lat: 200, lng: 7 }).expect(
      400,
    );
  });

  it('stores app positions only during the mission: accepted, from 2 h before pickup, until Job completed', async () => {
    const { ref, token } = await appTrip();
    const before = await sendPosition(ref, token, NICE).expect(201);
    expect(before.body).toEqual({ tracking: false });

    await step({ ref, token }, { step: 'ACCEPTED' }).expect(201);
    const during = await sendPosition(ref, token, NICE).expect(201);
    expect(during.body).toEqual({ tracking: true });
    expect(await trail(ref)).toEqual([expect.objectContaining(NICE)]);

    await step({ ref, token }, { step: 'DROPPED' }).expect(201);
    const after = await sendPosition(ref, token, MONACO).expect(201);
    expect(after.body).toEqual({ tracking: false });
    expect(await trail(ref)).toHaveLength(1);

    // Accepted the evening before: nothing until 2 h before pickup.
    const later = await appTrip(5 * HOUR, 'marc.lambert@example.com');
    await step(later, { step: 'ACCEPTED' }).expect(201);
    const early = await sendPosition(later.ref, later.token, NICE).expect(201);
    expect(early.body).toEqual({ tracking: false });
    expect(await trail(later.ref)).toEqual([]);
  });

  it("refuses a position for another driver's trip, or without a session", async () => {
    const mine = await appTrip();
    const other = await appTrip(HOUR, 'marc.lambert@example.com');
    await step(other, { step: 'ACCEPTED' }).expect(201);
    await sendPosition(other.ref, mine.token, NICE).expect(404);
    await request(server())
      .post(`/api/driver-app/trips/${other.ref}/position`)
      .send(NICE)
      .expect(401);
    await sendPosition(other.ref, other.token, { lat: 'x' }).expect(400);
  });

  it('sends the mission window with each trip of the app', async () => {
    const { token } = await appTrip(HOUR);
    const res = await request(server())
      .get('/api/driver-app/trips')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const [trip] = res.body as {
      pickupAt: string;
      trackingFrom: string;
      trackingUntil: string;
    }[];
    const pickup = new Date(trip.pickupAt).getTime();
    expect(new Date(trip.trackingFrom).getTime()).toBe(pickup - 2 * HOUR);
    expect(new Date(trip.trackingUntil).getTime()).toBe(pickup + 12 * HOUR);
  });

  it('lists drivers on a mission on the Live map, orange after 10 min without a position, red when location is off', async () => {
    const { ref, token } = await appTrip();
    // Sent but not accepted, and accepted too early: not on a mission.
    const notAccepted = await appTrip(HOUR, 'marc.lambert@example.com');
    const tooEarly = await appTrip(5 * HOUR, 'sophie.martin@example.com');
    await step(tooEarly, { step: 'ACCEPTED' }).expect(201);
    expect(await liveMap()).toEqual([]);

    await step({ ref, token }, { step: 'ACCEPTED' }).expect(201);
    await sendPosition(ref, token, NICE).expect(201);
    let [entry] = await liveMap();
    expect(entry).toMatchObject({
      ref,
      driverName: expect.stringContaining('Julien') as unknown,
      step: 'ACCEPTED',
      mode: 'APP',
      state: 'OK',
      position: expect.objectContaining(NICE) as unknown,
    });
    expect((await liveMap()).map((e) => e.ref)).not.toContain(notAccepted.ref);

    await prisma.driverPosition.updateMany({
      where: { trip: { ref } },
      data: { at: new Date(Date.now() - 11 * MIN) },
    });
    [entry] = await liveMap();
    expect(entry.state).toBe('STALE');

    await sendPosition(ref, token, { locationOff: true }).expect(201);
    [entry] = await liveMap();
    expect(entry.state).toBe('OFF');
    expect(entry.position).toMatchObject(NICE);

    await request(server()).get('/api/live-map').expect(401);
  });

  it('shows a partner chauffeur on the link in grey, with the positions and step points of the page', async () => {
    const partnerRef = await createDriver('partner.driver@example.com');
    const ref = await createTrip({ subContractor: true, partnerRef });
    const t = signPartnerLink(SECRET, ref, `${partnerRef}:track`, '');
    await request(server())
      .post(`/api/partner-links/${ref}/track/step?t=${t}`)
      .send({ step: 'ACCEPTED', ...MONACO })
      .expect(201);
    await request(server())
      .post(`/api/partner-links/${ref}/track/position?t=${t}`)
      .send(NICE)
      .expect(201);

    expect(
      (await staffSteps(ref)).find((s) => s.step === 'ACCEPTED'),
    ).toMatchObject(MONACO);
    const [entry] = await liveMap();
    expect(entry).toMatchObject({
      ref,
      mode: 'LINK',
      state: 'LINK',
      position: expect.objectContaining(NICE) as unknown,
    });
    await prisma.driverPosition.updateMany({
      data: { at: new Date(Date.now() - 60 * MIN) },
    });
    expect((await liveMap())[0].state).toBe('LINK');
  });

  it('raises no position alert for a driver signed in on their web link only', async () => {
    const { ref, token } = await appTrip();
    await step({ ref, token }, { step: 'ACCEPTED' }).expect(201);
    await prisma.tripStep.updateMany({
      data: { occurredAt: new Date(Date.now() - 11 * MIN) },
    });
    expect((await liveMap())[0]).toMatchObject({ mode: 'APP', state: 'STALE' });

    await prisma.driverSession.updateMany({ data: { viaLink: true } });
    expect((await liveMap())[0]).toMatchObject({ mode: 'LINK', state: 'LINK' });
  });

  it('ignores a partner page position outside the mission window, without breaking the page', async () => {
    const partnerRef = await createDriver('partner.driver@example.com');
    const ref = await createTrip(
      { subContractor: true, partnerRef },
      26 * HOUR,
    );
    const t = signPartnerLink(SECRET, ref, `${partnerRef}:track`, '');
    await request(server())
      .post(`/api/partner-links/${ref}/track/step?t=${t}`)
      .send({ step: 'ACCEPTED' })
      .expect(201);
    await request(server())
      .post(`/api/partner-links/${ref}/track/position?t=${t}`)
      .send(NICE)
      .expect(201);
    expect(await trail(ref)).toEqual([]);
  });

  it('deletes the trail after 30 days but keeps the step points', async () => {
    const { ref, token } = await appTrip();
    await step({ ref, token }, { step: 'ACCEPTED', ...NICE }).expect(201);
    const trip = await prisma.trip.findUniqueOrThrow({ where: { ref } });
    await prisma.driverPosition.create({
      data: {
        tripId: trip.id,
        lat: 1,
        lng: 1,
        source: 'APP',
        at: new Date(Date.now() - 31 * 24 * HOUR),
      },
    });
    await sendPosition(ref, token, MONACO).expect(201);
    expect(await trail(ref)).toEqual([expect.objectContaining(MONACO)]);
    expect(
      (await staffSteps(ref)).find((s) => s.step === 'ACCEPTED'),
    ).toMatchObject(NICE);
  });

  it('keeps the trail for signed-in staff only', async () => {
    const { ref } = await appTrip();
    await request(server()).get(`/api/trips/${ref}/positions`).expect(401);
  });
});
