import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './utils/test-app';
import { resetDatabase, TEST_ADMIN } from './utils/reset-db';
import { loginAs } from './utils/auth';
import { PrismaService } from '../src/prisma/prisma.service';
import { GeoService } from '../src/geo/geo.service';

interface TripBody {
  ref: string;
  estimatedEndAt: string | null;
}

describe('Estimated end of a trip (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let cookie: string;
  let travel: jest.SpyInstance;

  beforeAll(async () => {
    ({ app } = await createTestApp());
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    cookie = await loginAs(app, TEST_ADMIN.email, TEST_ADMIN.password);
    // Google stands in as a fixed 25-minute drive.
    travel = jest
      .spyOn(app.get(GeoService), 'travelMinutes')
      .mockResolvedValue(25);
  });

  afterEach(() => {
    travel.mockRestore();
  });

  afterAll(async () => {
    await app.close();
  });

  const server = () => app.getHttpServer() as Parameters<typeof request>[0];
  const PICKUP = '2026-06-01T14:30:00.000Z';
  const MIN = 60_000;

  async function clientRef(): Promise<string> {
    const res = await request(server())
      .post('/api/clients')
      .set('Cookie', cookie)
      .send({
        clientType: 'INDIVIDUAL',
        contactFirstName: 'Jane',
        contactLastName: 'Doe',
        pocPhone: '+33611111111',
      })
      .expect(201);
    return (res.body as { ref: string }).ref;
  }

  const BASE = {
    countryCode: 'FR',
    pickupAt: PICKUP,
    pickupLocation: 'Nice Airport',
    dropoffLocation: 'Monaco',
    service: 'TSF',
    passengerName: 'John Passenger',
  };

  const endOf = (body: unknown) =>
    new Date((body as TripBody).estimatedEndAt ?? 0).getTime();

  it('stores pickup + driving time + 15 min on creation', async () => {
    const res = await request(server())
      .post('/api/trips')
      .set('Cookie', cookie)
      .send({ ...BASE, clientRef: await clientRef() })
      .expect(201);
    expect(travel).toHaveBeenCalledWith(
      'Nice Airport',
      'Monaco',
      new Date(PICKUP),
    );
    expect(endOf(res.body)).toBe(new Date(PICKUP).getTime() + 40 * MIN);
  });

  it('allows 45 min off a commercial flight, and recomputes when the time changes', async () => {
    const ref = await clientRef();
    const created = await request(server())
      .post('/api/trips')
      .set('Cookie', cookie)
      .send({ ...BASE, clientRef: ref, flightNumber: 'AF7700' })
      .expect(201);
    expect(endOf(created.body)).toBe(new Date(PICKUP).getTime() + 70 * MIN);

    const later = '2026-06-01T16:30:00.000Z';
    const updated = await request(server())
      .put(`/api/trips/${(created.body as TripBody).ref}`)
      .set('Cookie', cookie)
      .send({
        ...BASE,
        clientRef: ref,
        flightNumber: 'AF7700',
        pickupAt: later,
      })
      .expect(200);
    expect(endOf((updated.body as { trip: unknown }).trip)).toBe(
      new Date(later).getTime() + 70 * MIN,
    );
  });

  it('ends a disposal after its hours without asking Google', async () => {
    const res = await request(server())
      .post('/api/trips')
      .set('Cookie', cookie)
      .send({
        ...BASE,
        clientRef: await clientRef(),
        service: 'ASD',
        hours: 4,
        dropoffLocation: undefined,
      })
      .expect(201);
    expect(travel).not.toHaveBeenCalled();
    expect(endOf(res.body)).toBe(new Date(PICKUP).getTime() + 240 * MIN);
  });

  it('saves the booking with no estimate when Google has no answer', async () => {
    travel.mockResolvedValue(null);
    const res = await request(server())
      .post('/api/trips')
      .set('Cookie', cookie)
      .send({ ...BASE, clientRef: await clientRef() })
      .expect(201);
    expect((res.body as TripBody).estimatedEndAt).toBeNull();
  });
  // Each call is billed by Google: an edit to something the drive does not
  // depend on never asks again, estimate or not.
  it('asks Google again only when the route, time or service changes', async () => {
    travel.mockResolvedValue(null);
    const ref = await clientRef();
    const created = await request(server())
      .post('/api/trips')
      .set('Cookie', cookie)
      .send({ ...BASE, clientRef: ref })
      .expect(201);
    expect(travel).toHaveBeenCalledTimes(1);

    await request(server())
      .put(`/api/trips/${(created.body as TripBody).ref}`)
      .set('Cookie', cookie)
      .send({ ...BASE, clientRef: ref, passengerName: 'Someone Else' })
      .expect(200);
    expect(travel).toHaveBeenCalledTimes(1);
  });
});
