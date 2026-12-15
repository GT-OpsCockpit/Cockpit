import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './utils/test-app';
import { driverPayload } from './utils/driver-payload';
import { resetDatabase, TEST_ADMIN } from './utils/reset-db';
import { loginAs } from './utils/auth';
import { PrismaService } from '../src/prisma/prisma.service';

// The driver app's sign-in and "My trips" list — see
// docs/feature-requests/driver-app-sign-in.md.

interface SignedIn {
  token: string;
  driver: {
    id: string;
    ref: string;
    firstName: string;
    lastName: string;
    email: string;
  };
}

interface AppTrip {
  ref: string;
  steps: { step: string }[];
  pocPhone: string | null;
  flightNumber: string | null;
  nameboard: string | null;
  [key: string]: unknown;
}

const TRIP_FIELDS = {
  countryCode: 'FR',
  pickupLocation: 'Nice Airport',
  dropoffLocation: 'Cannes',
  service: 'TSF',
  passengerName: 'John Passenger',
};

const inDays = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString();

describe('Driver app (e2e)', () => {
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
  });

  afterAll(async () => {
    await app.close();
  });

  const server = () => app.getHttpServer() as Parameters<typeof request>[0];

  async function createDriver(
    email: string,
    phone = '+33622222222',
  ): Promise<{ ref: string }> {
    const res = await request(server())
      .post('/api/drivers')
      .set('Cookie', cookie)
      .send(driverPayload({ email, phone, firstName: 'Julien' }))
      .expect(201);
    return res.body as { ref: string };
  }

  let clientRef: string | undefined;
  async function createTrip(
    driverRef: string,
    extra: Record<string, unknown> = {},
  ): Promise<string> {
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
    const res = await request(server())
      .post('/api/trips')
      .set('Cookie', cookie)
      .send({
        ...TRIP_FIELDS,
        pickupAt: inDays(1),
        clientRef,
        driverRef,
        ...extra,
      })
      .expect(201);
    return (res.body as { ref: string }).ref;
  }

  const send = (ref: string) =>
    request(server())
      .post(`/api/trips/${ref}/dispatch-driver`)
      .set('Cookie', cookie)
      .expect(201);

  async function signIn(email: string): Promise<SignedIn> {
    const asked = await request(server())
      .post('/api/driver-auth/request-code')
      .send({ email })
      .expect(201);
    const code = (asked.body as { devCode?: string }).devCode;
    expect(code).toMatch(/^\d{6}$/);
    const res = await request(server())
      .post('/api/driver-auth/verify')
      .send({ email, code })
      .expect(201);
    return res.body as SignedIn;
  }

  const myTrips = (token: string) =>
    request(server())
      .get('/api/driver-app/trips')
      .set('Authorization', `Bearer ${token}`);

  beforeEach(() => {
    clientRef = undefined;
  });

  it('signs a driver in with their email and a code, whatever the case or spaces they type', async () => {
    const driver = await createDriver('julien.petit@example.com');
    const signed = await signIn('  Julien.Petit@Example.com ');
    expect(signed.token.length).toBeGreaterThanOrEqual(40);
    expect(signed.driver).toMatchObject({
      ref: driver.ref,
      firstName: 'Julien',
      lastName: 'Driver',
      email: 'julien.petit@example.com',
    });
    await myTrips(signed.token).expect(200);
  });

  it('tells an unknown or deactivated email that no active driver has it', async () => {
    const res = await request(server())
      .post('/api/driver-auth/request-code')
      .send({ email: 'nobody@example.com' })
      .expect(404);
    expect((res.body as { error: string }).error).toMatch(
      /No active driver/,
    );

    const driver = await createDriver('gone@example.com');
    await request(server())
      .patch(`/api/drivers/${driver.ref}/active`)
      .set('Cookie', cookie)
      .send({ active: false })
      .expect(200);
    await request(server())
      .post('/api/driver-auth/request-code')
      .send({ email: 'gone@example.com' })
      .expect(404);
  });

  it('refuses a wrong code, and retires the code on the 5th wrong try', async () => {
    await createDriver('julien.petit@example.com');
    const asked = await request(server())
      .post('/api/driver-auth/request-code')
      .send({ email: 'julien.petit@example.com' })
      .expect(201);
    const code = (asked.body as { devCode: string }).devCode;
    const wrong = code === '000000' ? '111111' : '000000';

    for (let i = 0; i < 4; i++) {
      await request(server())
        .post('/api/driver-auth/verify')
        .send({ email: 'julien.petit@example.com', code: wrong })
        .expect(401);
    }
    await request(server())
      .post('/api/driver-auth/verify')
      .send({ email: 'julien.petit@example.com', code: wrong })
      .expect(429);
    // The right code no longer works: a new one has to be asked for.
    await request(server())
      .post('/api/driver-auth/verify')
      .send({ email: 'julien.petit@example.com', code })
      .expect(400);
  });

  it('sends at most 5 codes per driver per hour', async () => {
    await createDriver('julien.petit@example.com');
    for (let i = 0; i < 5; i++) {
      await request(server())
        .post('/api/driver-auth/request-code')
        .send({ email: 'julien.petit@example.com' })
        .expect(201);
    }
    await request(server())
      .post('/api/driver-auth/request-code')
      .send({ email: 'julien.petit@example.com' })
      .expect(429);
  });

  it("lists only the driver's own trips once sent, never cancelled or old ones, never prices, and marks them Received", async () => {
    const me = await createDriver('julien.petit@example.com');
    const other = await createDriver(
      'marc.lambert@example.com',
      '+33633333333',
    );

    const sent = await createTrip(me.ref, {
      pickupIata: 'NCE',
      flightNumber: 'BA342',
      nameboard: 'Ms Olivia SMITH',
    });
    await send(sent);
    await createTrip(me.ref); // assigned, not sent yet
    const othersTrip = await createTrip(other.ref);
    await send(othersTrip);
    const cancelled = await createTrip(me.ref);
    await send(cancelled);
    await request(server())
      .post(`/api/trips/${cancelled}/cancel-assignment`)
      .set('Cookie', cookie)
      .send({ cancellationFee: 'FIFTY' })
      .expect(201);
    const old = await createTrip(me.ref, { pickupAt: inDays(-31) });
    await send(old);

    const { token } = await signIn('julien.petit@example.com');
    const res = await myTrips(token).expect(200);
    const trips = res.body as AppTrip[];

    expect(trips.map((t) => t.ref)).toEqual([sent]);
    const [trip] = trips;
    expect(trip.flightNumber).toBe('BA342');
    expect(trip.nameboard).toBe('Ms Olivia SMITH');
    expect(trip).toHaveProperty('pocPhone');
    for (const field of ['price', 'priceHt', 'vat', 'invoiceId', 'client']) {
      expect(trip).not.toHaveProperty(field);
    }
    expect(trip.steps.map((s) => s.step)).toEqual(
      expect.arrayContaining(['TRANSMITTED', 'RECEIVED']),
    );
    const steps = await prisma.tripStep.findMany({
      where: { trip: { ref: sent } },
    });
    expect(steps.map((s) => s.step)).toContain('RECEIVED');
  });

  it('cuts access at once when the driver is deactivated, and drops a trip reassigned to someone else', async () => {
    const me = await createDriver('julien.petit@example.com');
    const other = await createDriver(
      'marc.lambert@example.com',
      '+33633333333',
    );
    const ref = await createTrip(me.ref);
    await send(ref);
    const { token } = await signIn('julien.petit@example.com');
    expect((await myTrips(token).expect(200)).body).toHaveLength(1);

    await request(server())
      .put(`/api/trips/${ref}`)
      .set('Cookie', cookie)
      .send({
        ...TRIP_FIELDS,
        pickupAt: inDays(1),
        clientRef,
        driverRef: other.ref,
      })
      .expect(200);
    expect((await myTrips(token).expect(200)).body).toHaveLength(0);

    await request(server())
      .patch(`/api/drivers/${me.ref}/active`)
      .set('Cookie', cookie)
      .send({ active: false })
      .expect(200);
    await myTrips(token).expect(401);
  });

  it('ends the session on sign-out', async () => {
    await createDriver('julien.petit@example.com');
    const { token } = await signIn('julien.petit@example.com');
    await request(server())
      .post('/api/driver-auth/logout')
      .set('Authorization', `Bearer ${token}`)
      .expect(201);
    await myTrips(token).expect(401);
  });

  it('keeps driver and staff access apart', async () => {
    await createDriver('julien.petit@example.com');
    const { token } = await signIn('julien.petit@example.com');

    await myTrips('not-a-token').expect(401);
    await request(server()).get('/api/driver-app/trips').expect(401);
    await request(server())
      .get('/api/driver-app/trips')
      .set('Cookie', cookie)
      .expect(401);
    await request(server())
      .get('/api/trips')
      .set('Authorization', `Bearer ${token}`)
      .expect(401);
  });
});
