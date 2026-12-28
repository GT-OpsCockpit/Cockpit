import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './utils/test-app';
import { driverPayload } from './utils/driver-payload';
import { resetDatabase, TEST_ADMIN } from './utils/reset-db';
import { loginAs } from './utils/auth';
import { driverBearer } from './utils/driver-session';
import { PrismaService } from '../src/prisma/prisma.service';

interface TripBody {
  ref: string;
  dispatched: boolean;
  steps: { step: string }[];
  notifyWarning?: string | null;
}

/**
 * WHATSAPP_ENABLED=false (Twilio / Meta Business not working yet): nothing is
 * sent, and nothing that used to send may fail or be lost because of it.
 */
describe('WhatsApp switched off (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let cookie: string;

  beforeAll(async () => {
    ({ app } = await createTestApp({ whatsappOff: true }));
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

  /** A tracked booking (the POC would hear of each step) with a driver and a POC. */
  async function trackedTrip(): Promise<TripBody> {
    const client = await request(server())
      .post('/api/clients')
      .set('Cookie', cookie)
      .send({
        clientType: 'INDIVIDUAL',
        contactFirstName: 'Jane',
        contactLastName: 'Doe',
        pocPhone: '+33611111111',
      })
      .expect(201);
    const driver = await request(server())
      .post('/api/drivers')
      .set('Cookie', cookie)
      .send(driverPayload({ phone: '+33622222222' }))
      .expect(201);
    const created = await request(server())
      .post('/api/trips')
      .set('Cookie', cookie)
      .send({
        countryCode: 'FR',
        pickupAt: '2026-06-01T14:30:00.000Z',
        pickupLocation: 'Nice Airport',
        dropoffLocation: 'Cannes',
        service: 'TSF',
        passengerName: 'John Passenger',
        tracking: true,
        clientRef: (client.body as { ref: string }).ref,
        driverRef: (driver.body as { ref: string }).ref,
      })
      .expect(201);
    return created.body as TripBody;
  }

  it('says so in /meta, for the screens', async () => {
    const res = await request(server())
      .get('/api/meta')
      .set('Cookie', cookie)
      .expect(200);
    expect((res.body as { whatsappEnabled: boolean }).whatsappEnabled).toBe(
      false,
    );
  });

  it('assigning a driver saves without a "failed to send" warning', async () => {
    const trip = await trackedTrip();
    expect(trip.notifyWarning ?? null).toBeNull();
  });

  it('Send to the driver marks the trip as sent', async () => {
    const trip = await trackedTrip();
    const res = await request(server())
      .post(`/api/trips/${trip.ref}/dispatch-driver`)
      .set('Cookie', cookie)
      .expect(201);
    expect((res.body as TripBody).dispatched).toBe(true);
    expect((res.body as TripBody).steps.map((s) => s.step)).toContain(
      'TRANSMITTED',
    );
  });

  it("a driver's step on a tracked booking is recorded, and their page is told no message went out", async () => {
    const trip = await trackedTrip();
    const { driver } = await prisma.trip.findUniqueOrThrow({
      where: { ref: trip.ref },
      include: { driver: true },
    });
    const bearer = await driverBearer(prisma, driver!.ref);
    const res = await request(server())
      .post(`/api/trips/${trip.ref}/notify`)
      .set('Authorization', bearer)
      .send({ step: 'ARRIVED' })
      .expect(201);
    const body = res.body as {
      skipped?: boolean;
      trip: { tracking: boolean; steps: { step: string }[] };
    };
    expect(body.skipped).toBe(true);
    expect(body.trip.tracking).toBe(false);
    expect(body.trip.steps.map((s) => s.step)).toContain('ARRIVED');

    const page = await request(server())
      .get(`/api/driver-app/trips/${trip.ref}`)
      .set('Authorization', bearer)
      .expect(200);
    expect((page.body as { tracking: boolean }).tracking).toBe(false);
  });

  it('a step moved on from Cockpit is recorded', async () => {
    const trip = await trackedTrip();
    for (const step of ['TRANSMITTED', 'RECEIVED', 'ACCEPTED', 'ENROUTE']) {
      await prisma.tripStep.create({
        data: {
          trip: { connect: { ref: trip.ref } },
          step: step as 'ACCEPTED',
        },
      });
    }
    const res = await request(server())
      .post(`/api/trips/${trip.ref}/advance-step`)
      .set('Cookie', cookie)
      .expect(201);
    expect((res.body as { skipped?: boolean }).skipped).toBe(true);
    const steps = await prisma.tripStep.findMany({
      where: { trip: { ref: trip.ref } },
    });
    expect(steps.map((s) => s.step)).toContain('ARRIVED');
  });
});
