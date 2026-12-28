import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './utils/test-app';
import { driverPayload } from './utils/driver-payload';
import { resetDatabase, TEST_ADMIN } from './utils/reset-db';
import { loginAs } from './utils/auth';
import { driverBearer } from './utils/driver-session';
import { PrismaService } from '../src/prisma/prisma.service';
import { InMemoryWhatsAppProvider } from './utils/in-memory-whatsapp.provider';

interface TripBody {
  ref: string;
  driverId: string | null;
  dispatched: boolean;
  assignmentCancelled: boolean;
  tracking: boolean;
  steps: { step: string }[];
  instructions: string | null;
}

interface ClientBody {
  ref: string;
  pocPhone: string;
}

interface DriverBody {
  ref: string;
}

describe('Trips (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let whatsapp: InMemoryWhatsAppProvider;
  let cookie: string;

  beforeAll(async () => {
    ({ app, whatsapp } = await createTestApp());
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    whatsapp.clear();
    cookie = await loginAs(app, TEST_ADMIN.email, TEST_ADMIN.password);
  });

  afterAll(async () => {
    await app.close();
  });

  const server = () => app.getHttpServer() as Parameters<typeof request>[0];

  async function createClient(pocPhone = '+33611111111'): Promise<ClientBody> {
    const res = await request(server())
      .post('/api/clients')
      .set('Cookie', cookie)
      .send({
        clientType: 'INDIVIDUAL',
        contactFirstName: 'Jane',
        contactLastName: 'Doe',
        // "No POC phone" is an omitted field, which is what the web sends for a
        // blank one — '' would be a value, and not a phone number.
        ...(pocPhone ? { pocPhone } : {}),
      })
      .expect(201);
    return res.body as ClientBody;
  }

  async function createDriver(phone = '+33622222222'): Promise<DriverBody> {
    const res = await request(server())
      .post('/api/drivers')
      .set('Cookie', cookie)
      .send(driverPayload({ phone }))
      .expect(201);
    return res.body as DriverBody;
  }

  const BASE_TRIP = {
    countryCode: 'FR',
    pickupAt: '2026-06-01T14:30:00.000Z',
    pickupLocation: 'Nice Airport',
    dropoffLocation: 'Cannes',
    service: 'TSF',
    passengerName: 'John Passenger',
    // WhatsApp tracking is opt-in since the client email confirmation feature;
    // these scenarios are about the POC messages, so they turn it on.
    tracking: true,
  };

  it('creates a trip with an auto-generated R-{clientRef}-{YY}-{seq} ref', async () => {
    const client = await createClient();
    const res = await request(server())
      .post('/api/trips')
      .set('Cookie', cookie)
      .send({ ...BASE_TRIP, clientRef: client.ref })
      .expect(201);
    const yy = String(new Date().getFullYear()).slice(-2);
    expect((res.body as TripBody).ref).toBe(`R-${client.ref}-${yy}-1`);
  });

  it('enforces service-specific rules: ASD needs hours 2-48, SPEC needs instructions, others need a dropoff', async () => {
    const client = await createClient();

    await request(server())
      .post('/api/trips')
      .set('Cookie', cookie)
      .send({ ...BASE_TRIP, clientRef: client.ref, dropoffLocation: undefined })
      .expect(400);

    await request(server())
      .post('/api/trips')
      .set('Cookie', cookie)
      .send({
        ...BASE_TRIP,
        clientRef: client.ref,
        service: 'ASD',
        dropoffLocation: undefined,
        hours: 1,
      })
      .expect(400);
    await request(server())
      .post('/api/trips')
      .set('Cookie', cookie)
      .send({
        ...BASE_TRIP,
        clientRef: client.ref,
        service: 'ASD',
        dropoffLocation: undefined,
        hours: 4,
      })
      .expect(201);

    await request(server())
      .post('/api/trips')
      .set('Cookie', cookie)
      .send({ ...BASE_TRIP, clientRef: client.ref, service: 'SPEC' })
      .expect(400);
    await request(server())
      .post('/api/trips')
      .set('Cookie', cookie)
      .send({
        ...BASE_TRIP,
        clientRef: client.ref,
        service: 'SPEC',
        instructions: 'Handle with care',
      })
      .expect(201);
  });

  it('requires an existing client and rejects a paxCount over the vehicle capacity', async () => {
    await request(server())
      .post('/api/trips')
      .set('Cookie', cookie)
      .send({ ...BASE_TRIP, clientRef: 'NOPE' })
      .expect(400);

    const client = await createClient();
    await request(server())
      .post('/api/trips')
      .set('Cookie', cookie)
      .send({
        ...BASE_TRIP,
        clientRef: client.ref,
        vehicleType: 'Business',
        paxCount: 10,
      })
      .expect(400);
  });

  it('resolves the POC phone from the client account when the trip has none, and 400s when neither has one to send WhatsApp updates to', async () => {
    const client = await createClient('');
    await request(server())
      .post('/api/trips')
      .set('Cookie', cookie)
      .send({ ...BASE_TRIP, clientRef: client.ref })
      .expect(400);
    // No POC at all is fine as long as nothing is to be sent to them.
    const withoutPoc = await request(server())
      .post('/api/trips')
      .set('Cookie', cookie)
      .send({ ...BASE_TRIP, clientRef: client.ref, tracking: false })
      .expect(201);
    expect(withoutPoc.body).toMatchObject({ pocPhone: null, pocEmail: null });

    const res = await request(server())
      .post('/api/trips')
      .set('Cookie', cookie)
      .send({ ...BASE_TRIP, clientRef: client.ref, pocPhone: '+33699999999' })
      .expect(201);
    expect((res.body as unknown as { pocPhone: string }).pocPhone).toBe(
      '+33699999999',
    );
  });

  it('never hands out the same ref to two concurrent creations racing on the same freed sequence', async () => {
    const client = await createClient();
    const t1 = await request(server())
      .post('/api/trips')
      .set('Cookie', cookie)
      .send({ ...BASE_TRIP, clientRef: client.ref })
      .expect(201);
    const t2 = await request(server())
      .post('/api/trips')
      .set('Cookie', cookie)
      .send({ ...BASE_TRIP, clientRef: client.ref })
      .expect(201);
    await request(server())
      .post(`/api/trips/${(t1.body as TripBody).ref}/cancel-assignment`)
      .set('Cookie', cookie)
      .send({})
      .expect(201);
    await request(server())
      .post(`/api/trips/${(t2.body as TripBody).ref}/cancel-assignment`)
      .set('Cookie', cookie)
      .send({})
      .expect(201);

    const [a, b] = await Promise.all([
      request(server())
        .post('/api/trips')
        .set('Cookie', cookie)
        .send({ ...BASE_TRIP, clientRef: client.ref }),
      request(server())
        .post('/api/trips')
        .set('Cookie', cookie)
        .send({ ...BASE_TRIP, clientRef: client.ref }),
    ]);
    expect(a.status).toBe(201);
    expect(b.status).toBe(201);
    expect((a.body as TripBody).ref).not.toBe((b.body as TripBody).ref);
  });

  it('reuses the smallest freed sequence number after a free cancellation', async () => {
    const client = await createClient();
    const t1 = await request(server())
      .post('/api/trips')
      .set('Cookie', cookie)
      .send({ ...BASE_TRIP, clientRef: client.ref })
      .expect(201);
    await request(server())
      .post(`/api/trips/${(t1.body as TripBody).ref}/cancel-assignment`)
      .set('Cookie', cookie)
      .send({})
      .expect(201);

    const t2 = await request(server())
      .post('/api/trips')
      .set('Cookie', cookie)
      .send({ ...BASE_TRIP, clientRef: client.ref })
      .expect(201);
    expect((t2.body as TripBody).ref).toBe((t1.body as TripBody).ref);
  });

  it('runs the full pipeline from creation to dropped, messaging the POC on assignment and at each step they hear about', async () => {
    const client = await createClient();
    const driver = await createDriver();
    const created = await request(server())
      .post('/api/trips')
      .set('Cookie', cookie)
      .send({ ...BASE_TRIP, clientRef: client.ref, driverRef: driver.ref })
      .expect(201);
    const ref = (created.body as TripBody).ref;
    // The POC is told who their driver is as soon as one is assigned.
    expect(whatsapp.sent).toHaveLength(1);
    expect(whatsapp.sent[0].phone).toBe(client.pocPhone);

    await request(server())
      .post(`/api/trips/${ref}/dispatch-driver`)
      .set('Cookie', cookie)
      .expect(201);
    expect(whatsapp.sent).toHaveLength(2);
    expect(whatsapp.sent[1].phone).toBe('+33622222222'); // to the driver, not the POC

    // The driver opening their link auto-stamps "received".
    const publicView = await request(server())
      .get(`/api/driver-app/trips/${ref}`)
      .set('Authorization', await driverBearer(prisma, driver.ref))
      .expect(200);
    expect((publicView.body as TripBody).steps.map((s) => s.step)).toEqual(
      expect.arrayContaining(['TRANSMITTED', 'RECEIVED']),
    );

    for (let i = 0; i < 5; i++) {
      await request(server())
        .post(`/api/trips/${ref}/advance-step`)
        .set('Cookie', cookie)
        .expect(201);
    }
    // 1 (assigned, to POC) + 1 (dispatch-driver, to driver) + 3 (arrived,
    // on board, dropped, to POC): accepted and on my way message no one.
    expect(whatsapp.sent).toHaveLength(5);
    expect(
      whatsapp.sent.slice(2).every((m) => m.phone === client.pocPhone),
    ).toBe(true);

    await request(server())
      .post(`/api/trips/${ref}/advance-step`)
      .set('Cookie', cookie)
      .expect(400);
  });

  it("a driver's step is recorded as given, without enforcing pipeline order", async () => {
    const client = await createClient();
    const driver = await createDriver();
    const created = await request(server())
      .post('/api/trips')
      .set('Cookie', cookie)
      .send({ ...BASE_TRIP, clientRef: client.ref, driverRef: driver.ref })
      .expect(201);
    const ref = (created.body as TripBody).ref;

    await request(server())
      .post(`/api/trips/${ref}/notify`)
      .set('Authorization', await driverBearer(prisma, driver.ref))
      .send({ step: 'DROPPED' })
      .expect(201);
    // The driver assigned, then the drop-off.
    expect(whatsapp.sent).toHaveLength(2);
    const steps = await prisma.tripStep.findMany({ where: { trip: { ref } } });
    expect(steps.map((s) => s.step)).toEqual(['DROPPED']);
  });

  it("the response to a driver's step never leaks price or the raw client record either", async () => {
    const client = await createClient();
    const driver = await createDriver();
    const created = await request(server())
      .post('/api/trips')
      .set('Cookie', cookie)
      .send({
        ...BASE_TRIP,
        clientRef: client.ref,
        driverRef: driver.ref,
        priceEur: 250,
      })
      .expect(201);
    const ref = (created.body as TripBody).ref;

    const res = await request(server())
      .post(`/api/trips/${ref}/notify`)
      .set('Authorization', await driverBearer(prisma, driver.ref))
      .send({ step: 'ACCEPTED' })
      .expect(201);
    const trip = (res.body as { trip: { priceEur?: string; client?: unknown } })
      .trip;
    expect(trip.priceEur).toBeUndefined();
    expect(trip.client).toBeUndefined();
  });

  it('skips the WhatsApp send (but still records the step) when tracking is disabled', async () => {
    const client = await createClient();
    const driver = await createDriver();
    const created = await request(server())
      .post('/api/trips')
      .set('Cookie', cookie)
      .send({
        ...BASE_TRIP,
        clientRef: client.ref,
        driverRef: driver.ref,
        tracking: false,
      })
      .expect(201);
    const ref = (created.body as TripBody).ref;

    const res = await request(server())
      .post(`/api/trips/${ref}/notify`)
      .set('Authorization', await driverBearer(prisma, driver.ref))
      .send({ step: 'ACCEPTED' })
      .expect(201);
    expect((res.body as { skipped: boolean }).skipped).toBe(true);
    expect(whatsapp.sent).toHaveLength(0);
  });

  it('surfaces a 500 when the WhatsApp provider fails during advance-step', async () => {
    const client = await createClient();
    const driver = await createDriver();
    const created = await request(server())
      .post('/api/trips')
      .set('Cookie', cookie)
      .send({ ...BASE_TRIP, clientRef: client.ref, driverRef: driver.ref })
      .expect(201);
    const ref = (created.body as TripBody).ref;

    // transmitted, received, accepted and on my way send nothing; arrived is
    // the first step that messages the POC, and that send fails.
    for (let i = 0; i < 4; i++) {
      await request(server())
        .post(`/api/trips/${ref}/advance-step`)
        .set('Cookie', cookie)
        .expect(201);
    }
    whatsapp.failNext = true;
    await request(server())
      .post(`/api/trips/${ref}/advance-step`)
      .set('Cookie', cookie)
      .expect(500); // arrived: fails
  });

  it('reassigning the driver resets steps/dispatched/assignmentCancelled', async () => {
    const client = await createClient();
    const driverA = await createDriver('+33622222222');
    const driverB = await createDriver('+33633333333');
    const created = await request(server())
      .post('/api/trips')
      .set('Cookie', cookie)
      .send({ ...BASE_TRIP, clientRef: client.ref, driverRef: driverA.ref })
      .expect(201);
    const ref = (created.body as TripBody).ref;

    await request(server())
      .post(`/api/trips/${ref}/dispatch-driver`)
      .set('Cookie', cookie)
      .expect(201);
    await request(server())
      .post(`/api/trips/${ref}/advance-step`)
      .set('Cookie', cookie)
      .expect(201); // received

    const putRes = await request(server())
      .put(`/api/trips/${ref}`)
      .set('Cookie', cookie)
      .send({ ...BASE_TRIP, clientRef: client.ref, driverRef: driverB.ref })
      .expect(200);
    const updated = (putRes.body as { trip: TripBody }).trip;
    expect(updated.steps).toEqual([]);
    expect(updated.dispatched).toBe(false);
  });

  it('cancel-assignment: Free (or no fee) deletes the trip and frees its ref; a paid fee keeps it as a stopped booking', async () => {
    const client = await createClient();
    const driver = await createDriver();

    const freeTrip = await request(server())
      .post('/api/trips')
      .set('Cookie', cookie)
      .send({ ...BASE_TRIP, clientRef: client.ref, driverRef: driver.ref })
      .expect(201);
    const freeRes = await request(server())
      .post(`/api/trips/${(freeTrip.body as TripBody).ref}/cancel-assignment`)
      .set('Cookie', cookie)
      .send({ cancellationFee: 'FREE' })
      .expect(201);
    expect((freeRes.body as { deleted: boolean }).deleted).toBe(true);
    await request(server())
      .get(`/api/trips/${(freeTrip.body as TripBody).ref}`)
      .expect(404);

    const paidTrip = await request(server())
      .post('/api/trips')
      .set('Cookie', cookie)
      .send({ ...BASE_TRIP, clientRef: client.ref, driverRef: driver.ref })
      .expect(201);
    const paidRes = await request(server())
      .post(`/api/trips/${(paidTrip.body as TripBody).ref}/cancel-assignment`)
      .set('Cookie', cookie)
      .send({ cancellationFee: 'FIFTY' })
      .expect(201);
    const paidBody = paidRes.body as { trip: TripBody };
    expect(paidBody.trip.assignmentCancelled).toBe(true);
    expect(paidBody.trip.driverId).toBeNull();

    // Blocked from advancing while cancelled.
    await request(server())
      .post(`/api/trips/${(paidTrip.body as TripBody).ref}/advance-step`)
      .set('Cookie', cookie)
      .expect(400);
  });

  it('starts a company-only sub-contract at "Sent", lets it be marked Confirmed by hand, then blocks advance-step', async () => {
    const client = await createClient();
    const created = await request(server())
      .post('/api/trips')
      .set('Cookie', cookie)
      .send({ ...BASE_TRIP, clientRef: client.ref, subContractor: true })
      .expect(201);
    const trip = created.body as TripBody & { subContractor: boolean };
    expect(trip.dispatched).toBe(true);
    expect(trip.steps.map((s) => s.step)).toEqual(['TRANSMITTED']);

    // The partner confirms outside the app: the dispatcher records it.
    const confirmed = await request(server())
      .post(`/api/trips/${trip.ref}/advance-step`)
      .set('Cookie', cookie)
      .expect(201);
    expect(
      (confirmed.body as { trip: TripBody }).trip.steps.map((s) => s.step),
    ).toEqual(['TRANSMITTED', 'ACCEPTED']);

    // No driver on file: nothing further can be recorded.
    await request(server())
      .post(`/api/trips/${trip.ref}/advance-step`)
      .set('Cookie', cookie)
      .expect(400);
  });

  it('rejects an unresolvable driverRef/partnerRef instead of silently dropping it', async () => {
    const client = await createClient();
    await request(server())
      .post('/api/trips')
      .set('Cookie', cookie)
      .send({ ...BASE_TRIP, clientRef: client.ref, driverRef: 'NOPE' })
      .expect(400);
    await request(server())
      .post('/api/trips')
      .set('Cookie', cookie)
      .send({
        ...BASE_TRIP,
        clientRef: client.ref,
        subContractor: true,
        partnerRef: 'NOPE',
      })
      .expect(400);
  });

  it('resets dispatched on a PUT that edits any field, even without reassigning', async () => {
    const client = await createClient();
    const driver = await createDriver();
    const created = await request(server())
      .post('/api/trips')
      .set('Cookie', cookie)
      .send({ ...BASE_TRIP, clientRef: client.ref, driverRef: driver.ref })
      .expect(201);
    const ref = (created.body as TripBody).ref;
    await request(server())
      .post(`/api/trips/${ref}/dispatch-driver`)
      .set('Cookie', cookie)
      .expect(201);

    const putRes = await request(server())
      .put(`/api/trips/${ref}`)
      .set('Cookie', cookie)
      .send({
        ...BASE_TRIP,
        clientRef: client.ref,
        driverRef: driver.ref,
        pickupLocation: 'Nice Airport — Terminal 2',
      })
      .expect(200);
    // The driver was told a pickup point that no longer holds — the Send
    // button has to re-arm so they get the new one (server.js:2470).
    expect((putRes.body as { trip: TripBody }).trip.dispatched).toBe(false);
  });

  it('clears a stale cancellationFee once the trip is reassigned', async () => {
    const client = await createClient();
    const driverA = await createDriver('+33622222222');
    const driverB = await createDriver('+33633333333');
    const created = await request(server())
      .post('/api/trips')
      .set('Cookie', cookie)
      .send({ ...BASE_TRIP, clientRef: client.ref, driverRef: driverA.ref })
      .expect(201);
    const ref = (created.body as TripBody).ref;
    await request(server())
      .post(`/api/trips/${ref}/cancel-assignment`)
      .set('Cookie', cookie)
      .send({ cancellationFee: 'FIFTY' })
      .expect(201);

    const putRes = await request(server())
      .put(`/api/trips/${ref}`)
      .set('Cookie', cookie)
      .send({ ...BASE_TRIP, clientRef: client.ref, driverRef: driverB.ref })
      .expect(200);
    const updated = (
      putRes.body as { trip: TripBody & { cancellationFee: string | null } }
    ).trip;
    expect(updated.cancellationFee).toBeNull();
    expect(updated.assignmentCancelled).toBe(false);
  });

  it('refuses a step from the former driver once the trip is cancelled', async () => {
    const client = await createClient();
    const driver = await createDriver();
    const created = await request(server())
      .post('/api/trips')
      .set('Cookie', cookie)
      .send({ ...BASE_TRIP, clientRef: client.ref, driverRef: driver.ref })
      .expect(201);
    const ref = (created.body as TripBody).ref;
    await request(server())
      .post(`/api/trips/${ref}/cancel-assignment`)
      .set('Cookie', cookie)
      .send({ cancellationFee: 'FIFTY' })
      .expect(201);

    await request(server())
      .post(`/api/trips/${ref}/notify`)
      .set('Authorization', await driverBearer(prisma, driver.ref))
      .send({ step: 'DROPPED' })
      .expect(404);
  });

  it('sends the partner name (not "null") on a sub-contracted, partner-assigned trip', async () => {
    const client = await createClient();
    const partner = await createDriver('+33644444444');
    const created = await request(server())
      .post('/api/trips')
      .set('Cookie', cookie)
      .send({
        ...BASE_TRIP,
        clientRef: client.ref,
        subContractor: true,
        partnerRef: partner.ref,
      })
      .expect(201);
    const ref = (created.body as TripBody).ref;

    // Sent and Confirmed are recorded by hand on a sub-contract, on my way
    // messages no one, then arrived is the real WhatsApp send to the POC.
    for (let i = 0; i < 4; i++) {
      await request(server())
        .post(`/api/trips/${ref}/advance-step`)
        .set('Cookie', cookie)
        .expect(201);
    }
    expect(whatsapp.sent).toHaveLength(1);

    const lastMessage = whatsapp.sent[whatsapp.sent.length - 1];
    expect(lastMessage.body).not.toContain('null');
    expect(lastMessage.body).toContain('Bob Driver');
  });

  it('auto-stamps RECEIVED (and TRANSMITTED if missing) when a partner opens their driver link', async () => {
    const client = await createClient();
    const partner = await createDriver('+33655555555');
    const created = await request(server())
      .post('/api/trips')
      .set('Cookie', cookie)
      .send({
        ...BASE_TRIP,
        clientRef: client.ref,
        subContractor: true,
        partnerRef: partner.ref,
      })
      .expect(201);
    const ref = (created.body as TripBody).ref;

    const publicView = await request(server())
      .get(`/api/driver-app/trips/${ref}`)
      .set('Authorization', await driverBearer(prisma, partner.ref))
      .expect(200);
    expect((publicView.body as TripBody).steps.map((s) => s.step)).toEqual(
      expect.arrayContaining(['TRANSMITTED', 'RECEIVED']),
    );
  });

  describe('GET /api/driver-app/trips/:ref — the driver link (/driver/:ref)', () => {
    interface PublicTripBody {
      ref: string;
      clientName: string;
      pocName: string | null;
      pocPhone: string | null;
      instructions: string | null;
      priceEur?: string;
      partnerRateEur?: string;
      client?: unknown;
      driver?: unknown;
    }

    async function createTrackedTrip() {
      const client = await createClient('+33699999999');
      const driver = await createDriver();
      const created = await request(server())
        .post('/api/trips')
        .set('Cookie', cookie)
        .send({
          ...BASE_TRIP,
          service: 'SPEC',
          instructions: 'Handle with care',
          clientRef: client.ref,
          driverRef: driver.ref,
          priceEur: 250,
          partnerRateEur: 100,
        })
        .expect(201);
      return { ref: (created.body as TripBody).ref, driver };
    }

    const open = (ref: string, bearer?: string) => {
      const req = request(server()).get(`/api/driver-app/trips/${ref}`);
      return bearer ? req.set('Authorization', bearer) : req;
    };
    const stepAs = (ref: string, bearer?: string) => {
      const req = request(server()).post(`/api/trips/${ref}/notify`);
      return (bearer ? req.set('Authorization', bearer) : req).send({
        step: 'ACCEPTED',
      });
    };

    it('gives the driver the contact and the instructions, never price, partner rate, or the raw client/driver records', async () => {
      const { ref, driver } = await createTrackedTrip();
      const res = await open(ref, await driverBearer(prisma, driver.ref));
      expect(res.status).toBe(200);
      const body = res.body as PublicTripBody;
      expect(body.pocPhone).toBe('+33699999999');
      expect(body.instructions).toBe('Handle with care');
      expect(body.priceEur).toBeUndefined();
      expect(body.partnerRateEur).toBeUndefined();
      expect(body.client).toBeUndefined();
      expect(body.driver).toBeUndefined();
    });

    // Julien, 2026-12-28: the link is tied to the driver's sign-in, and only
    // the assigned, active driver has access.
    it('opens to the assigned driver only: not without signing in, nor to staff or another driver', async () => {
      const { ref } = await createTrackedTrip();
      const other = await driverBearer(
        prisma,
        (await createDriver('+33644444444')).ref,
      );

      await open(ref).expect(401);
      await open(ref).set('Cookie', cookie).expect(401);
      await open(ref, other).expect(404);
      await stepAs(ref).expect(401);
      await stepAs(ref).set('Cookie', cookie).expect(401);
      await stepAs(ref, other).expect(404);
      // The former public address is closed.
      await request(server()).get(`/api/trips/${ref}`).expect(404);
      // And nothing was marked on the way.
      expect(await prisma.tripStep.count({ where: { trip: { ref } } })).toBe(0);
    });

    it('closes at once when the driver is deactivated or the trip goes to someone else', async () => {
      const { ref, driver } = await createTrackedTrip();
      const bearer = await driverBearer(prisma, driver.ref);
      await open(ref, bearer).expect(200);

      await prisma.driver.update({
        where: { ref: driver.ref },
        data: { active: false },
      });
      await open(ref, bearer).expect(401);
      await stepAs(ref, bearer).expect(401);

      await prisma.driver.update({
        where: { ref: driver.ref },
        data: { active: true },
      });
      const next = await createDriver('+33644444444');
      await prisma.trip.update({
        where: { ref },
        data: { driver: { connect: { ref: next.ref } } },
      });
      await open(ref, bearer).expect(404);
      await stepAs(ref, bearer).expect(404);
    });

    // Regression test for a real race hit manually against the dev stack:
    // React StrictMode's double effect-invoke fires two near-simultaneous
    // requests for the trip on first mount; both see RECEIVED absent
    // and race to insert it, and @@unique([tripId, step]) on TripStep threw
    // P2002 for the loser (a bare 500) before skipDuplicates was added to
    // the createMany in markReceived().
    it('two concurrent opens of the driver link both succeed and stamp RECEIVED exactly once', async () => {
      const client = await createClient();
      const driver = await createDriver();
      const created = await request(server())
        .post('/api/trips')
        .set('Cookie', cookie)
        .send({ ...BASE_TRIP, clientRef: client.ref, driverRef: driver.ref })
        .expect(201);
      const ref = (created.body as TripBody).ref;

      const bearer = await driverBearer(prisma, driver.ref);
      const [first, second] = await Promise.all([
        open(ref, bearer),
        open(ref, bearer),
      ]);
      expect(first.status).toBe(200);
      expect(second.status).toBe(200);

      const finalSteps = (await open(ref, bearer).expect(200)).body as TripBody;
      expect(
        finalSteps.steps.filter((s) => s.step === 'RECEIVED'),
      ).toHaveLength(1);
      expect(
        finalSteps.steps.filter((s) => s.step === 'TRANSMITTED'),
      ).toHaveLength(1);
    });
  });

  describe('GET /api/trips — server-side date-window filtering', () => {
    // Single source of truth for "what's on the Bookings board" moved from
    // apps/web's trip-status.ts (isPastDay/periodMatches/baseVisibility,
    // recomputed client-side against a full unfiltered fetch) into
    // TripsService.list() — see ADR-0005.
    function isoOffsetDays(days: number): string {
      const d = new Date();
      d.setUTCDate(d.getUTCDate() + days);
      return d.toISOString();
    }

    it('defaults to period=upcoming: hides a past-pickup trip, keeps a future one', async () => {
      const client = await createClient();
      const past = await request(server())
        .post('/api/trips')
        .set('Cookie', cookie)
        .send({
          ...BASE_TRIP,
          clientRef: client.ref,
          pickupAt: isoOffsetDays(-2),
        })
        .expect(201);
      const future = await request(server())
        .post('/api/trips')
        .set('Cookie', cookie)
        .send({
          ...BASE_TRIP,
          clientRef: client.ref,
          pickupAt: isoOffsetDays(2),
        })
        .expect(201);

      const list = await request(server())
        .get('/api/trips')
        .set('Cookie', cookie)
        .expect(200);
      const refs = (list.body as TripBody[]).map((t) => t.ref);
      expect(refs).toContain((future.body as TripBody).ref);
      expect(refs).not.toContain((past.body as TripBody).ref);
    });

    async function seedPastPair() {
      const client = await createClient();
      const driver = await createDriver();
      const pastAssigned = await request(server())
        .post('/api/trips')
        .set('Cookie', cookie)
        .send({
          ...BASE_TRIP,
          clientRef: client.ref,
          pickupAt: isoOffsetDays(-2),
          driverRef: driver.ref,
        })
        .expect(201);
      const pastUnassigned = await request(server())
        .post('/api/trips')
        .set('Cookie', cookie)
        .send({
          ...BASE_TRIP,
          clientRef: client.ref,
          pickupAt: isoOffsetDays(-2),
        })
        .expect(201);
      return {
        assignedRef: (pastAssigned.body as TripBody).ref,
        unassignedRef: (pastUnassigned.body as TripBody).ref,
      };
    }

    it('board=true hides a past+assigned trip, but keeps a past+unassigned one (needs-attention backlog)', async () => {
      const { assignedRef, unassignedRef } = await seedPastPair();

      const list = await request(server())
        .get('/api/trips?period=all&board=true')
        .set('Cookie', cookie)
        .expect(200);
      const refs = (list.body as TripBody[]).map((t) => t.ref);
      expect(refs).not.toContain(assignedRef);
      expect(refs).toContain(unassignedRef);
    });

    it('period=all without board returns past assigned trips — Invoicing bills completed months', async () => {
      const { assignedRef, unassignedRef } = await seedPastPair();

      const list = await request(server())
        .get('/api/trips?period=all')
        .set('Cookie', cookie)
        .expect(200);
      const refs = (list.body as TripBody[]).map((t) => t.ref);
      expect(refs).toContain(assignedRef);
      expect(refs).toContain(unassignedRef);
    });

    // The Planning Gantt's window and the Invoicing/Partner billing month are
    // real date ranges, which the named periods cannot express — they used to
    // ask for period=all (no bound) and narrow in the browser.
    describe('an explicit from/to window', () => {
      it('bounds the list at both ends, `from` inclusive and `to` exclusive', async () => {
        const client = await createClient();
        const mkAt = async (pickupAt: string) => {
          const res = await request(server())
            .post('/api/trips')
            .set('Cookie', cookie)
            .send({ ...BASE_TRIP, clientRef: client.ref, pickupAt })
            .expect(201);
          return (res.body as TripBody).ref;
        };
        // Both bounds are pinned to a single instant and reused for the seeded
        // pickups AND the query, so the boundary rows really sit ON them
        // rather than a few milliseconds either side.
        const from = isoOffsetDays(-3);
        const to = isoOffsetDays(0);

        const before = await mkAt(isoOffsetDays(-5));
        const onFrom = await mkAt(from);
        const inside = await mkAt(isoOffsetDays(-2));
        const onTo = await mkAt(to);
        const after = await mkAt(isoOffsetDays(3));

        const list = await request(server())
          .get(`/api/trips?from=${from}&to=${to}`)
          .set('Cookie', cookie)
          .expect(200);
        const refs = (list.body as TripBody[]).map((t) => t.ref);
        expect(refs).toContain(onFrom);
        expect(refs).toContain(inside);
        expect(refs).not.toContain(before);
        expect(refs).not.toContain(onTo);
        expect(refs).not.toContain(after);
      });

      // Otherwise a caller that means "this window" would silently also get
      // the 'upcoming' default and lose the whole past half of it.
      it('replaces the period default rather than narrowing it', async () => {
        const client = await createClient();
        const past = await request(server())
          .post('/api/trips')
          .set('Cookie', cookie)
          .send({
            ...BASE_TRIP,
            clientRef: client.ref,
            pickupAt: isoOffsetDays(-2),
          })
          .expect(201);

        const list = await request(server())
          .get(`/api/trips?from=${isoOffsetDays(-4)}&to=${isoOffsetDays(4)}`)
          .set('Cookie', cookie)
          .expect(200);
        expect((list.body as TripBody[]).map((t) => t.ref)).toContain(
          (past.body as TripBody).ref,
        );
      });
    });

    // The Partner log shows nothing but farmed-out bookings, and used to
    // download every trip ever recorded to find them.
    it('hasPartner=true keeps only the bookings farmed out to a partner', async () => {
      const client = await createClient();
      const partner = await request(server())
        .post('/api/drivers')
        .set('Cookie', cookie)
        .send(
          driverPayload({
            firstName: 'Paul',
            lastName: 'Partner',
            phone: '+33699000042',
            company: 'Riviera Cars',
            email: 'paul.window@riviera.test',
          }),
        )
        .expect(201);
      const plain = await request(server())
        .post('/api/trips')
        .set('Cookie', cookie)
        .send({ ...BASE_TRIP, clientRef: client.ref })
        .expect(201);
      const farmedOut = await request(server())
        .post('/api/trips')
        .set('Cookie', cookie)
        .send({
          ...BASE_TRIP,
          clientRef: client.ref,
          subContractor: true,
          partnerRef: (partner.body as { ref: string }).ref,
        })
        .expect(201);

      const list = await request(server())
        .get('/api/trips?period=all&hasPartner=true')
        .set('Cookie', cookie)
        .expect(200);
      const refs = (list.body as TripBody[]).map((t) => t.ref);
      expect(refs).toContain((farmedOut.body as TripBody).ref);
      expect(refs).not.toContain((plain.body as TripBody).ref);
    });

    // The Bookings board's filter bar, which used to narrow an unbounded
    // fetch in the browser (applyBookingFilters).
    describe('the board filters', () => {
      async function seedBoard() {
        const client = await request(server())
          .post('/api/clients')
          .set('Cookie', cookie)
          .send({
            clientType: 'INDIVIDUAL',
            contactFirstName: 'Marc',
            contactLastName: 'Dubois',
            pocPhone: '+33612345678',
          })
          .expect(201);
        const other = await createClient();
        const driver = await request(server())
          .post('/api/drivers')
          .set('Cookie', cookie)
          .send(
            driverPayload({
              firstName: 'Julien',
              lastName: 'Petit',
              phone: '+33698765432',
            }),
          )
          .expect(201);

        const mk = async (body: Record<string, unknown>) => {
          const res = await request(server())
            .post('/api/trips')
            .set('Cookie', cookie)
            .send({ ...BASE_TRIP, ...body })
            .expect(201);
          return (res.body as TripBody).ref;
        };
        return {
          clientRef: (client.body as ClientBody).ref,
          otherClientRef: other.ref,
          driverRef: (driver.body as { ref: string }).ref,
          mine: await mk({
            clientRef: (client.body as ClientBody).ref,
            driverRef: (driver.body as { ref: string }).ref,
            passengerName: 'Alice Traveller',
            vehicleType: 'Business',
            service: 'TSF',
          }),
          theirs: await mk({
            clientRef: other.ref,
            passengerName: 'Bob Other',
            service: 'SPEC',
            instructions: 'Bring a booster seat',
          }),
        };
      }

      const refsOf = async (qs: string) => {
        const res = await request(server())
          .get(`/api/trips?period=all&${qs}`)
          .set('Cookie', cookie)
          .expect(200);
        return (res.body as TripBody[]).map((t) => t.ref);
      };

      it('searches the account name a dispatcher actually types, which is derived and not a column', async () => {
        const { mine, theirs } = await seedBoard();
        const refs = await refsOf('search=Marc%20Dubois');
        expect(refs).toContain(mine);
        expect(refs).not.toContain(theirs);
      });

      it('searches the trip ref, the passenger and the driver name too', async () => {
        const { mine, theirs } = await seedBoard();
        expect(await refsOf(`search=${mine}`)).toEqual([mine]);
        expect(await refsOf('search=Alice')).toContain(mine);
        expect(await refsOf('search=Julien%20Petit')).toContain(mine);
        expect(await refsOf('search=Alice')).not.toContain(theirs);
      });

      it('finds nothing for a token that appears nowhere', async () => {
        await seedBoard();
        expect(await refsOf('search=Nonexistent')).toEqual([]);
      });

      it('scopes by account, passenger, vehicle type and service', async () => {
        const { clientRef, mine, theirs } = await seedBoard();
        expect(await refsOf(`clientRef=${clientRef}`)).toContain(mine);
        expect(await refsOf(`clientRef=${clientRef}`)).not.toContain(theirs);
        expect(await refsOf('passenger=bob')).toEqual([theirs]);
        expect(await refsOf('vehicleType=Business')).toContain(mine);
        expect(await refsOf('vehicleType=Business')).not.toContain(theirs);
        expect(await refsOf('service=SPEC')).toEqual([theirs]);
      });

      // What the Passenger and Ref/PO filter boxes suggest: values already
      // entered on bookings, whatever their date.
      describe('GET /trips/filter-values', () => {
        const valuesOf = async (qs: string) => {
          const res = await request(server())
            .get(`/api/trips/filter-values?${qs}`)
            .set('Cookie', cookie)
            .expect(200);
          return (res.body as { values: string[] }).values;
        };

        it('suggests each passenger once, latest pickup first, narrowed by the search', async () => {
          const { clientRef } = await seedBoard();
          for (const pickupAt of [
            '2026-07-01T10:00:00.000Z',
            '2025-01-01T10:00:00.000Z',
          ]) {
            await request(server())
              .post('/api/trips')
              .set('Cookie', cookie)
              .send({
                ...BASE_TRIP,
                clientRef,
                pickupAt,
                passengerName: 'Carol Again',
              })
              .expect(201);
          }
          const all = await valuesOf('field=passenger');
          expect(all[0]).toBe('Carol Again');
          expect([...all].sort()).toEqual([
            'Alice Traveller',
            'Bob Other',
            'Carol Again',
          ]);
          expect(await valuesOf('field=passenger&search=BOB')).toEqual([
            'Bob Other',
          ]);
        });

        it('suggests the Ref/PO of accounts that have bookings in the category asked for, never an empty one', async () => {
          const mkClient = async (body: Record<string, unknown>) => {
            const res = await request(server())
              .post('/api/clients')
              .set('Cookie', cookie)
              .send(body)
              .expect(201);
            return (res.body as ClientBody).ref;
          };
          const person = {
            clientType: 'INDIVIDUAL',
            contactFirstName: 'Rita',
            contactLastName: 'Refpo',
            pocPhone: '+33612345678',
          };
          const daily = await mkClient({ ...person, refPoOther: 'PO-DAILY' });
          await mkClient({ ...person, refPoOther: 'PO-UNUSED' });
          const event = await mkClient({
            clientType: 'EVENT',
            company: 'Suggested Grand Prix',
            refPoOther: 'PO-EVENT',
            pocPhone: '+33612345678',
            eventCountry: 'MC',
            eventArea: 'Monaco',
            eventStartDate: isoOffsetDays(1),
            eventEndDate: isoOffsetDays(3),
          });
          const noRefPo = await createClient();
          for (const clientRef of [daily, event, noRefPo.ref]) {
            await request(server())
              .post('/api/trips')
              .set('Cookie', cookie)
              .send({ ...BASE_TRIP, clientRef })
              .expect(201);
          }
          expect(await valuesOf('field=refPo')).toEqual(['PO-DAILY']);
          expect(await valuesOf('field=refPo&category=all')).toEqual([
            'PO-DAILY',
            'PO-EVENT',
          ]);
          expect(
            await valuesOf('field=refPo&category=all&search=event'),
          ).toEqual(['PO-EVENT']);
        });

        it('refuses an unknown field and an anonymous caller', async () => {
          await request(server())
            .get('/api/trips/filter-values?field=priceEur')
            .set('Cookie', cookie)
            .expect(400);
          await request(server())
            .get('/api/trips/filter-values?field=passenger')
            .expect(401);
        });
      });

      // The board's Driver column falls back to showing the partner, but its
      // Driver *filter* has always matched the driver only. Ported as-is.
      it('matches the driver only — a booking farmed out to a partner never matches', async () => {
        const { driverRef, mine } = await seedBoard();
        const partner = await request(server())
          .post('/api/drivers')
          .set('Cookie', cookie)
          .send(
            driverPayload({
              firstName: 'Paul',
              lastName: 'Partner',
              phone: '+33699000077',
              company: 'Riviera Cars',
              email: 'paul.board@riviera.test',
            }),
          )
          .expect(201);
        const farmedOut = await request(server())
          .post('/api/trips')
          .set('Cookie', cookie)
          .send({
            ...BASE_TRIP,
            clientRef: (await createClient()).ref,
            subContractor: true,
            partnerRef: (partner.body as { ref: string }).ref,
          })
          .expect(201);

        const refs = await refsOf(`driverRef=${driverRef}`);
        expect(refs).toEqual([mine]);
        expect(refs).not.toContain((farmedOut.body as TripBody).ref);

        // The search box is the other way round: the Driver column shows the
        // partner, so typing their name has to find the booking.
        expect(await refsOf('search=Paul%20Partner')).toEqual([
          (farmedOut.body as TripBody).ref,
        ]);
        expect(await refsOf('search=Riviera')).toEqual([
          (farmedOut.body as TripBody).ref,
        ]);
      });

      it('narrows further with each filter added, rather than widening', async () => {
        const { clientRef, mine } = await seedBoard();
        expect(await refsOf(`clientRef=${clientRef}&service=SPEC`)).toEqual([]);
        expect(await refsOf(`clientRef=${clientRef}&service=TSF`)).toEqual([
          mine,
        ]);
      });
    });

    // The Invoicing Customer tab, the Partner log and the Planning list used
    // to narrow an already-fetched list on these three (applyCustomerTripFilters,
    // applyPartnerFilters, and planning-page's own listTrips.filter) — they are
    // the server's now, like the board's own bar above.
    describe('the Invoicing and Planning filters', () => {
      const refsOf = async (qs: string) => {
        const res = await request(server())
          .get(`/api/trips?period=all&${qs}`)
          .set('Cookie', cookie)
          .expect(200);
        return (res.body as TripBody[]).map((t) => t.ref);
      };

      it('scopes by partner, and never by the in-house driver', async () => {
        const driver = await createDriver('+33633000011');
        const partner = await request(server())
          .post('/api/drivers')
          .set('Cookie', cookie)
          .send(
            driverPayload({
              firstName: 'Paul',
              lastName: 'Partner',
              phone: '+33633000012',
              company: 'Riviera Cars',
              email: 'paul.partnerref@riviera.test',
            }),
          )
          .expect(201);
        const partnerRef = (partner.body as DriverBody).ref;

        const inHouse = await request(server())
          .post('/api/trips')
          .set('Cookie', cookie)
          .send({
            ...BASE_TRIP,
            clientRef: (await createClient('+33611000011')).ref,
            driverRef: driver.ref,
          })
          .expect(201);
        const farmedOut = await request(server())
          .post('/api/trips')
          .set('Cookie', cookie)
          .send({
            ...BASE_TRIP,
            clientRef: (await createClient('+33611000012')).ref,
            subContractor: true,
            partnerRef,
          })
          .expect(201);

        const refs = await refsOf(`partnerRef=${partnerRef}`);
        expect(refs).toEqual([(farmedOut.body as TripBody).ref]);
        expect(refs).not.toContain((inHouse.body as TripBody).ref);
        // The mirror of driverRef, which matches the in-house driver only.
        expect(await refsOf(`driverRef=${partnerRef}`)).toEqual([]);
      });

      it('matches Ref/PO on the linked account, case-insensitively and on a substring', async () => {
        const withRefPo = await request(server())
          .post('/api/clients')
          .set('Cookie', cookie)
          .send({
            clientType: 'INDIVIDUAL',
            contactFirstName: 'Rita',
            contactLastName: 'Refpo',
            pocPhone: '+33611000021',
            refPoOther: 'PO-2026-1234',
          })
          .expect(201);
        const other = await createClient('+33611000022');

        const mk = async (clientRef: string) => {
          const res = await request(server())
            .post('/api/trips')
            .set('Cookie', cookie)
            .send({ ...BASE_TRIP, clientRef })
            .expect(201);
          return (res.body as TripBody).ref;
        };
        const mine = await mk((withRefPo.body as ClientBody).ref);
        const theirs = await mk(other.ref);

        expect(await refsOf('refPo=po-2026')).toEqual([mine]);
        expect(await refsOf('refPo=po-2026')).not.toContain(theirs);
        expect(await refsOf('refPo=nope')).toEqual([]);
      });

      // Ref/PO, the account and the category all narrow the SAME `where.client`
      // — one must not silently replace the others. Two accounts share the
      // Ref/PO here, so replacing rather than merging widens the result.
      it('combines Ref/PO with the account and category filters rather than replacing them', async () => {
        const mkClient = async (
          first: string,
          phone: string,
        ): Promise<string> => {
          const res = await request(server())
            .post('/api/clients')
            .set('Cookie', cookie)
            .send({
              clientType: 'INDIVIDUAL',
              contactFirstName: first,
              contactLastName: 'Refpo',
              pocPhone: phone,
              refPoOther: 'PO-777',
            })
            .expect(201);
          return (res.body as ClientBody).ref;
        };
        const mkTrip = async (clientRef: string): Promise<string> => {
          const res = await request(server())
            .post('/api/trips')
            .set('Cookie', cookie)
            .send({ ...BASE_TRIP, clientRef })
            .expect(201);
          return (res.body as TripBody).ref;
        };

        const mineRef = await mkClient('Rita', '+33611000031');
        const theirsRef = await mkClient('Rudy', '+33611000032');
        const mine = await mkTrip(mineRef);
        const theirs = await mkTrip(theirsRef);

        const both = await refsOf('refPo=PO-777');
        expect(both).toContain(mine);
        expect(both).toContain(theirs);

        expect(await refsOf(`clientRef=${mineRef}&refPo=PO-777`)).toEqual([
          mine,
        ]);
        expect(await refsOf(`clientRef=${mineRef}&refPo=PO-888`)).toEqual([]);
      });

      // Same seam again, from the other side: `category` is a `where.client`
      // key too, so a Ref/PO search must not smuggle Events bookings into a
      // caller that asked for the default 'daily'.
      it('keeps the category filter while searching Ref/PO', async () => {
        const event = await request(server())
          .post('/api/clients')
          .set('Cookie', cookie)
          .send({
            clientType: 'EVENT',
            company: 'Refpo Grand Prix',
            eventCountry: 'MC',
            eventArea: 'Monaco',
            eventStartDate: isoOffsetDays(1),
            eventEndDate: isoOffsetDays(3),
            pocPhone: '+33611000033',
            refPoOther: 'PO-EVT',
          })
          .expect(201);
        const trip = await request(server())
          .post('/api/trips')
          .set('Cookie', cookie)
          .send({ ...BASE_TRIP, clientRef: (event.body as ClientBody).ref })
          .expect(201);
        const ref = (trip.body as TripBody).ref;

        expect(await refsOf('refPo=PO-EVT')).toEqual([]);
        expect(await refsOf('refPo=PO-EVT&category=all')).toEqual([ref]);
      });

      it('scopes by the fleet vehicle actually assigned, by reg nbr', async () => {
        const vehicle = await request(server())
          .post('/api/fleet-vehicles')
          .set('Cookie', cookie)
          .send({
            category: 'Business',
            regNbr: 'FR-PLAN-01',
            make: 'Mercedes-Benz',
            model: 'E-Class',
            yearOfBuild: new Date().getFullYear() - 1,
            fourWD: false,
            nbPax: 3,
          })
          .expect(201);
        const regNbr = (vehicle.body as { regNbr: string }).regNbr;

        const assigned = await request(server())
          .post('/api/trips')
          .set('Cookie', cookie)
          .send({
            ...BASE_TRIP,
            clientRef: (await createClient('+33611000041')).ref,
            fleetRegNbr: regNbr,
          })
          .expect(201);
        const unassigned = await request(server())
          .post('/api/trips')
          .set('Cookie', cookie)
          .send({
            ...BASE_TRIP,
            clientRef: (await createClient('+33611000042')).ref,
          })
          .expect(201);

        const refs = await refsOf(`fleetRegNbr=${regNbr}`);
        expect(refs).toEqual([(assigned.body as TripBody).ref]);
        expect(refs).not.toContain((unassigned.body as TripBody).ref);
      });
    });

    it('the default category (daily) excludes Events-client trips, regardless of period', async () => {
      const eventClient = await request(server())
        .post('/api/clients')
        .set('Cookie', cookie)
        .send({
          clientType: 'EVENT',
          company: 'Grand Prix',
          eventCountry: 'MC',
          eventArea: 'Monaco',
          eventStartDate: isoOffsetDays(1),
          eventEndDate: isoOffsetDays(3),
          pocPhone: '+33611111111',
        })
        .expect(201);
      const trip = await request(server())
        .post('/api/trips')
        .set('Cookie', cookie)
        .send({
          ...BASE_TRIP,
          clientRef: (eventClient.body as ClientBody).ref,
          pickupAt: isoOffsetDays(1),
        })
        .expect(201);

      const list = await request(server())
        .get('/api/trips?period=all')
        .set('Cookie', cookie)
        .expect(200);
      const refs = (list.body as TripBody[]).map((t) => t.ref);
      expect(refs).not.toContain((trip.body as TripBody).ref);
    });

    it('rejects an invalid period value', async () => {
      await request(server())
        .get('/api/trips?period=nonsense')
        .set('Cookie', cookie)
        .expect(400);
    });
  });

  describe('GET /api/trips?category=… — Planning Gantt Daily/Event/All toggle', () => {
    function isoOffsetDays(days: number): string {
      const d = new Date();
      d.setUTCDate(d.getUTCDate() + days);
      return d.toISOString();
    }

    async function createEventClient(): Promise<ClientBody> {
      const res = await request(server())
        .post('/api/clients')
        .set('Cookie', cookie)
        .send({
          clientType: 'EVENT',
          company: 'Grand Prix',
          eventCountry: 'MC',
          eventArea: 'Monaco',
          eventStartDate: isoOffsetDays(1),
          eventEndDate: isoOffsetDays(3),
          pocPhone: '+33611111111',
        })
        .expect(201);
      return res.body as ClientBody;
    }

    it('category=event returns only Events-client trips; category=all returns both', async () => {
      const client = await createClient();
      const eventClient = await createEventClient();
      const dailyTrip = await request(server())
        .post('/api/trips')
        .set('Cookie', cookie)
        .send({
          ...BASE_TRIP,
          clientRef: client.ref,
          pickupAt: isoOffsetDays(1),
        })
        .expect(201);
      const eventTrip = await request(server())
        .post('/api/trips')
        .set('Cookie', cookie)
        .send({
          ...BASE_TRIP,
          clientRef: eventClient.ref,
          pickupAt: isoOffsetDays(1),
        })
        .expect(201);

      const eventOnly = await request(server())
        .get('/api/trips?period=all&category=event')
        .set('Cookie', cookie)
        .expect(200);
      const eventRefs = (eventOnly.body as TripBody[]).map((t) => t.ref);
      expect(eventRefs).toContain((eventTrip.body as TripBody).ref);
      expect(eventRefs).not.toContain((dailyTrip.body as TripBody).ref);

      const all = await request(server())
        .get('/api/trips?period=all&category=all')
        .set('Cookie', cookie)
        .expect(200);
      const allRefs = (all.body as TripBody[]).map((t) => t.ref);
      expect(allRefs).toContain((eventTrip.body as TripBody).ref);
      expect(allRefs).toContain((dailyTrip.body as TripBody).ref);
    });

    it('rejects an invalid category value', async () => {
      await request(server())
        .get('/api/trips?category=nonsense')
        .set('Cookie', cookie)
        .expect(400);
    });
  });

  describe('PATCH /api/trips/:ref/assign — Planning Gantt drag&drop', () => {
    interface FullTripBody extends TripBody {
      fleetVehicleId: string | null;
      vehicleType: { name: string } | null;
    }

    // Make/Model must be a valid combination for the given Category (see
    // CATEGORY_MODELS, apps/api/src/common/constants/fleet.ts).
    const MAKE_MODEL_BY_CATEGORY: Record<
      string,
      { make: string; model: string }
    > = {
      Business: { make: 'Mercedes-Benz', model: 'E-Class' },
      SUV: { make: 'Mercedes-Benz', model: 'GLE' },
    };

    async function createFleetVehicle(
      category: string,
      regNbr: string,
    ): Promise<{ ref: string; regNbr: string }> {
      const res = await request(server())
        .post('/api/fleet-vehicles')
        .set('Cookie', cookie)
        .send({
          category,
          regNbr,
          ...MAKE_MODEL_BY_CATEGORY[category],
          yearOfBuild: new Date().getFullYear() - 1,
          fourWD: false,
          nbPax: 3,
        })
        .expect(201);
      return res.body as { ref: string; regNbr: string };
    }

    // The legacy's quick-edit popups and the Gantt drag & drop all funnelled
    // through the full PUT with `notifyDriver: hadDriver` (quickUpdateTrip,
    // common.js:3310): reassigning a booking that already had a driver told
    // the POC about it. /assign skipped that entirely.
    it('tells the POC when a booking that already had a driver is reassigned', async () => {
      const client = await createClient();
      const driverA = await createDriver('+33622222222');
      const driverB = await createDriver('+33633333333');
      const created = await request(server())
        .post('/api/trips')
        .set('Cookie', cookie)
        .send({ ...BASE_TRIP, clientRef: client.ref, driverRef: driverA.ref })
        .expect(201);
      const ref = (created.body as TripBody).ref;
      whatsapp.clear();

      await request(server())
        .patch(`/api/trips/${ref}/assign`)
        .set('Cookie', cookie)
        .send({ driverRef: driverB.ref })
        .expect(200);

      expect(whatsapp.sent).toHaveLength(1);
      expect(whatsapp.sent[0].phone).toBe(client.pocPhone);
    });

    it('tells the POC who their driver is when the booking gets its first one', async () => {
      const client = await createClient();
      const driver = await createDriver('+33644444444');
      const created = await request(server())
        .post('/api/trips')
        .set('Cookie', cookie)
        .send({ ...BASE_TRIP, clientRef: client.ref })
        .expect(201);
      whatsapp.clear();

      await request(server())
        .patch(`/api/trips/${(created.body as TripBody).ref}/assign`)
        .set('Cookie', cookie)
        .send({ driverRef: driver.ref })
        .expect(200);

      // Same as a booking created with its driver: the POC learns who it is.
      expect(whatsapp.sent).toHaveLength(1);
      expect(whatsapp.sent[0].phone).toBe(client.pocPhone);
      expect(whatsapp.sent[0].body).toContain('a driver has been assigned');
    });

    it('stays quiet when tracking is off for that booking', async () => {
      const client = await createClient();
      const driverA = await createDriver('+33655555555');
      const driverB = await createDriver('+33666666666');
      const created = await request(server())
        .post('/api/trips')
        .set('Cookie', cookie)
        .send({
          ...BASE_TRIP,
          clientRef: client.ref,
          driverRef: driverA.ref,
          tracking: false,
        })
        .expect(201);
      whatsapp.clear();

      await request(server())
        .patch(`/api/trips/${(created.body as TripBody).ref}/assign`)
        .set('Cookie', cookie)
        .send({ driverRef: driverB.ref })
        .expect(200);

      expect(whatsapp.sent).toHaveLength(0);
    });

    // update()'s locked sub-contract exception, which /assign ignored: a
    // company-only farm-out has no driver to re-send to, so it stays pinned
    // at "Sent" instead of having its Send button re-armed.
    it('keeps a company-only sub-contract pinned at "Sent" instead of re-arming it', async () => {
      const client = await createClient();
      const created = await request(server())
        .post('/api/trips')
        .set('Cookie', cookie)
        .send({ ...BASE_TRIP, clientRef: client.ref, subContractor: true })
        .expect(201);
      const ref = (created.body as TripBody).ref;
      const vehicle = await createFleetVehicle('Business', 'SC-001-AA');

      const patched = await request(server())
        .patch(`/api/trips/${ref}/assign`)
        .set('Cookie', cookie)
        .send({ fleetRegNbr: vehicle.regNbr })
        .expect(200);

      expect(
        (patched.body as { trip: { dispatched: boolean } }).trip.dispatched,
      ).toBe(true);
    });

    // A company-only farm-out is pinned at "Sent", which means it must
    // actually carry the TRANSMITTED step that says so. Assigning a driver
    // wipes the progress like any reassignment — and the step has to come
    // back, or the booking shows "Send ?" on a Send button that is disabled
    // because dispatched is still true. update() already restamped it here;
    // /assign did not.
    it('restamps "Sent" on a company-only sub-contract whose progress a reassignment wiped', async () => {
      const client = await createClient();
      const driver = await createDriver('+33677777777');
      const created = await request(server())
        .post('/api/trips')
        .set('Cookie', cookie)
        .send({ ...BASE_TRIP, clientRef: client.ref, subContractor: true })
        .expect(201);
      const ref = (created.body as TripBody).ref;
      expect((created.body as TripBody).steps.map((s) => s.step)).toEqual([
        'TRANSMITTED',
      ]);

      const patched = await request(server())
        .patch(`/api/trips/${ref}/assign`)
        .set('Cookie', cookie)
        .send({ driverRef: driver.ref })
        .expect(200);

      const trip = (patched.body as { trip: TripBody }).trip;
      expect(trip.dispatched).toBe(true);
      expect(trip.steps.map((s) => s.step)).toEqual(['TRANSMITTED']);
    });

    it('reassigning the driver via /assign resets steps/dispatched/assignmentCancelled, same as the full PUT', async () => {
      const client = await createClient();
      const driverA = await createDriver('+33622222222');
      const driverB = await createDriver('+33633333333');
      const created = await request(server())
        .post('/api/trips')
        .set('Cookie', cookie)
        .send({ ...BASE_TRIP, clientRef: client.ref, driverRef: driverA.ref })
        .expect(201);
      const ref = (created.body as TripBody).ref;

      await request(server())
        .post(`/api/trips/${ref}/dispatch-driver`)
        .set('Cookie', cookie)
        .expect(201);
      await request(server())
        .post(`/api/trips/${ref}/advance-step`)
        .set('Cookie', cookie)
        .expect(201); // received

      const res = await request(server())
        .patch(`/api/trips/${ref}/assign`)
        .set('Cookie', cookie)
        .send({ driverRef: driverB.ref })
        .expect(200);
      const updated = (res.body as { trip: TripBody }).trip;
      expect(updated.driverId).not.toBeNull();
      expect(updated.steps).toEqual([]);
      expect(updated.dispatched).toBe(false);
    });

    it('an empty driverRef unassigns the driver', async () => {
      const client = await createClient();
      const driver = await createDriver();
      const created = await request(server())
        .post('/api/trips')
        .set('Cookie', cookie)
        .send({ ...BASE_TRIP, clientRef: client.ref, driverRef: driver.ref })
        .expect(201);

      const res = await request(server())
        .patch(`/api/trips/${(created.body as TripBody).ref}/assign`)
        .set('Cookie', cookie)
        .send({ driverRef: '' })
        .expect(200);
      expect((res.body as { trip: TripBody }).trip.driverId).toBeNull();
    });

    it('reassigning the fleet vehicle alone resets dispatched and the steps, like a driver reassignment', async () => {
      const client = await createClient();
      const driver = await createDriver();
      const vehicle = await createFleetVehicle('Business', 'AB-123-CD');
      const created = await request(server())
        .post('/api/trips')
        .set('Cookie', cookie)
        .send({
          ...BASE_TRIP,
          clientRef: client.ref,
          driverRef: driver.ref,
          vehicleType: 'Business',
          fleetRegNbr: vehicle.regNbr,
        })
        .expect(201);
      const ref = (created.body as TripBody).ref;
      await request(server())
        .post(`/api/trips/${ref}/dispatch-driver`)
        .set('Cookie', cookie)
        .expect(201);

      const vehicle2 = await createFleetVehicle('Business', 'EF-456-GH');
      const res = await request(server())
        .patch(`/api/trips/${ref}/assign`)
        .set('Cookie', cookie)
        .send({ fleetRegNbr: vehicle2.regNbr })
        .expect(200);
      const updated = res.body as { trip: FullTripBody };
      expect(updated.trip.fleetVehicleId).not.toBeNull();
      // Re-armed: the driver was told which car to take, and it changed.
      expect(updated.trip.dispatched).toBe(false);
      // ...and the status restarts too: a new car invalidates what the driver
      // was sent, so it must be sent and accepted again.
      expect(updated.trip.steps).toEqual([]);
    });

    it("rejects a fleet vehicle whose category is incompatible with the trip's vehicleType", async () => {
      const client = await createClient();
      const vehicle = await createFleetVehicle('SUV', 'AB-123-CD');
      const created = await request(server())
        .post('/api/trips')
        .set('Cookie', cookie)
        .send({ ...BASE_TRIP, clientRef: client.ref, vehicleType: 'Business' })
        .expect(201);

      await request(server())
        .patch(`/api/trips/${(created.body as TripBody).ref}/assign`)
        .set('Cookie', cookie)
        .send({ fleetRegNbr: vehicle.regNbr })
        .expect(400);
    });

    it('rejects an unresolvable driverRef/fleetRegNbr', async () => {
      const client = await createClient();
      const created = await request(server())
        .post('/api/trips')
        .set('Cookie', cookie)
        .send({ ...BASE_TRIP, clientRef: client.ref })
        .expect(201);
      const ref = (created.body as TripBody).ref;

      await request(server())
        .patch(`/api/trips/${ref}/assign`)
        .set('Cookie', cookie)
        .send({ driverRef: 'NOPE' })
        .expect(400);
      await request(server())
        .patch(`/api/trips/${ref}/assign`)
        .set('Cookie', cookie)
        .send({ fleetRegNbr: 'NOPE' })
        .expect(400);
    });
  });
  // Ported from autoAssignLinkedVehicleInBookingBar / quickUpdateTrip
  // (common.js:989/3320): a partner chauffeur's reserved vehicle is honoured
  // rather than left informational. Server-side here, so create, update and
  // the Planning drag & drop all get it from one place.
  describe('reserved vehicle auto-assignment', () => {
    async function createReservedPair(regNbr = 'ZZ-999-ZZ') {
      const driverRes = await request(server())
        .post('/api/drivers')
        .set('Cookie', cookie)
        .send(
          driverPayload({
            firstName: 'Res',
            lastName: 'Erved',
            phone: '+33699999999',
            company: 'Uber Elite',
            email: 'reserved@example.com',
          }),
        )
        .expect(201);
      const driver = driverRes.body as DriverBody;

      const vehicleRes = await request(server())
        .post('/api/fleet-vehicles')
        .set('Cookie', cookie)
        .send({
          category: 'Business',
          regNbr,
          make: 'Mercedes-Benz',
          model: 'E-Class',
          yearOfBuild: new Date().getFullYear() - 1,
          fourWD: false,
          nbPax: 3,
          isLocal: false,
          countryCode: 'FR',
          area: 'Nice',
          partnerCompany: 'Uber Elite',
          driverRef: driver.ref,
        })
        .expect(201);
      return { driver, vehicle: vehicleRes.body as { ref: string } };
    }

    async function createPlainVehicle(
      category: string,
      regNbr: string,
      model: string,
    ): Promise<{ ref: string; regNbr: string }> {
      const res = await request(server())
        .post('/api/fleet-vehicles')
        .set('Cookie', cookie)
        .send({
          category,
          regNbr,
          make: 'Mercedes-Benz',
          model,
          yearOfBuild: new Date().getFullYear() - 1,
          fourWD: false,
          nbPax: 3,
        })
        .expect(201);
      return res.body as { ref: string; regNbr: string };
    }

    it('attaches the reserved vehicle when a booking is created with that driver and no Reg Nbr', async () => {
      const client = await createClient();
      const { driver, vehicle } = await createReservedPair();

      const res = await request(server())
        .post('/api/trips')
        .set('Cookie', cookie)
        .send({
          ...BASE_TRIP,
          clientRef: client.ref,
          driverRef: driver.ref,
          vehicleType: 'Business',
        })
        .expect(201);
      expect(
        (res.body as { fleetVehicle: { ref: string } | null }).fleetVehicle
          ?.ref,
      ).toBe(vehicle.ref);
    });

    it('never overrides a Reg Nbr the dispatcher named explicitly', async () => {
      const client = await createClient();
      const { driver } = await createReservedPair();
      const chosen = await createPlainVehicle(
        'Business',
        'YY-888-YY',
        'E-Class',
      );

      const res = await request(server())
        .post('/api/trips')
        .set('Cookie', cookie)
        .send({
          ...BASE_TRIP,
          clientRef: client.ref,
          driverRef: driver.ref,
          vehicleType: 'Business',
          fleetRegNbr: chosen.regNbr,
        })
        .expect(201);
      expect(
        (res.body as { fleetVehicle: { regNbr: string } | null }).fleetVehicle
          ?.regNbr,
      ).toBe(chosen.regNbr);
    });

    it('skips a reserved vehicle whose category is incompatible with the booking', async () => {
      const client = await createClient();
      const { driver } = await createReservedPair();

      const res = await request(server())
        .post('/api/trips')
        .set('Cookie', cookie)
        .send({
          ...BASE_TRIP,
          clientRef: client.ref,
          driverRef: driver.ref,
          // The reserved vehicle is a Business; a Van booking can't use it.
          vehicleType: 'Van',
          paxCount: 1,
        })
        .expect(201);
      expect(
        (res.body as { fleetVehicleId: string | null }).fleetVehicleId,
      ).toBeNull();
    });

    it('applies on the Planning drag & drop too (PATCH /assign)', async () => {
      const client = await createClient();
      const { driver, vehicle } = await createReservedPair();
      const created = await request(server())
        .post('/api/trips')
        .set('Cookie', cookie)
        .send({ ...BASE_TRIP, clientRef: client.ref, vehicleType: 'Business' })
        .expect(201);

      const res = await request(server())
        .patch(`/api/trips/${(created.body as TripBody).ref}/assign`)
        .set('Cookie', cookie)
        .send({ driverRef: driver.ref })
        .expect(200);
      expect(
        (res.body as { trip: { fleetVehicle: { ref: string } | null } }).trip
          .fleetVehicle?.ref,
      ).toBe(vehicle.ref);
    });
  });
  // Changing who meets the passenger only makes sense while nobody is on site
  // yet — the legacy greyed the POC fields out from "In position" onwards
  // (isBeforeArrival, common.js:2391). Not a permission: no role lifts it.
  describe('the POC stops being editable once the driver is in position', () => {
    async function tripAtArrived() {
      const client = await createClient();
      const driver = await createDriver();
      const created = await request(server())
        .post('/api/trips')
        .set('Cookie', cookie)
        .send({
          ...BASE_TRIP,
          clientRef: client.ref,
          driverRef: driver.ref,
          pocName: 'Sophie Durand',
          pocPhone: '+33633333333',
        })
        .expect(201);
      const trip = created.body as TripBody;

      await request(server())
        .post(`/api/trips/${trip.ref}/dispatch-driver`)
        .set('Cookie', cookie)
        .expect(201);
      await request(server())
        .get(`/api/driver-app/trips/${trip.ref}`)
        .set('Authorization', await driverBearer(prisma, driver.ref))
        .expect(200);
      // TRANSMITTED + RECEIVED are stamped above; ACCEPTED → ENROUTE → ARRIVED.
      for (let i = 0; i < 3; i++) {
        await request(server())
          .post(`/api/trips/${trip.ref}/advance-step`)
          .set('Cookie', cookie)
          .expect(201);
      }
      return { trip, client, driver };
    }

    const putBody = (
      trip: TripBody,
      client: ClientBody,
      driver: DriverBody,
      overrides: Record<string, unknown>,
    ) => ({
      ...BASE_TRIP,
      clientRef: client.ref,
      driverRef: driver.ref,
      pocName: 'Sophie Durand',
      pocPhone: '+33633333333',
      ...overrides,
    });

    it('refuses a POC change from "In position" onwards', async () => {
      const { trip, client, driver } = await tripAtArrived();

      await request(server())
        .put(`/api/trips/${trip.ref}`)
        .set('Cookie', cookie)
        .send(putBody(trip, client, driver, { pocName: 'Someone Else' }))
        .expect(400);

      await request(server())
        .put(`/api/trips/${trip.ref}`)
        .set('Cookie', cookie)
        .send(putBody(trip, client, driver, { pocPhone: '+33644444444' }))
        .expect(400);
    });

    it('still allows every other edit on the same trip', async () => {
      const { trip, client, driver } = await tripAtArrived();

      await request(server())
        .put(`/api/trips/${trip.ref}`)
        .set('Cookie', cookie)
        .send(putBody(trip, client, driver, { instructions: 'Gate B' }))
        .expect(200);
    });

    it('allows a POC change while the driver is still on the way', async () => {
      const client = await createClient();
      const driver = await createDriver();
      const created = await request(server())
        .post('/api/trips')
        .set('Cookie', cookie)
        .send({
          ...BASE_TRIP,
          clientRef: client.ref,
          driverRef: driver.ref,
          pocName: 'Sophie Durand',
          pocPhone: '+33633333333',
        })
        .expect(201);
      const trip = created.body as TripBody;

      await request(server())
        .post(`/api/trips/${trip.ref}/dispatch-driver`)
        .set('Cookie', cookie)
        .expect(201);
      await request(server())
        .get(`/api/driver-app/trips/${trip.ref}`)
        .set('Authorization', await driverBearer(prisma, driver.ref))
        .expect(200);
      // ACCEPTED → ENROUTE, one short of ARRIVED.
      for (let i = 0; i < 2; i++) {
        await request(server())
          .post(`/api/trips/${trip.ref}/advance-step`)
          .set('Cookie', cookie)
          .expect(201);
      }

      await request(server())
        .put(`/api/trips/${trip.ref}`)
        .set('Cookie', cookie)
        .send(putBody(trip, client, driver, { pocName: 'Someone Else' }))
        .expect(200);
    });
  });
  // A pre-filled mailto: draft the dispatcher still has to send themselves —
  // openSubcontractEmailDraft (common.js:2636) and
  // openCanceledSubcontractEmailDraft (:2686), neither of which was ported.
  describe('GET /trips/:ref/subcontract-email', () => {
    async function createPartner(overrides: Record<string, unknown> = {}) {
      const res = await request(server())
        .post('/api/drivers')
        .set('Cookie', cookie)
        .send(
          driverPayload({
            firstName: 'Paul',
            lastName: 'Partner',
            phone: '+33699000001',
            company: 'Riviera Cars',
            email: 'paul@riviera.test',
            ...overrides,
          }),
        )
        .expect(201);
      return res.body as { ref: string };
    }

    async function farmedOutTrip(partnerRef: string) {
      const client = await createClient();
      const res = await request(server())
        .post('/api/trips')
        .set('Cookie', cookie)
        .send({
          ...BASE_TRIP,
          clientRef: client.ref,
          subContractor: true,
          partnerRef,
          partnerRateEur: 150,
        })
        .expect(201);
      return res.body as TripBody;
    }

    async function draft(ref: string, query: string) {
      const res = await request(server())
        .get(`/api/trips/${ref}/subcontract-email?${query}`)
        .set('Cookie', cookie)
        .expect(200);
      return res.body as { to: string | null; subject: string; body: string };
    }

    it('recaps the mission to the partner chauffeur on file', async () => {
      const partner = await createPartner();
      const trip = await farmedOutTrip(partner.ref);

      const mail = await draft(trip.ref, 'kind=assigned');
      expect(mail.to).toBe('paul@riviera.test');
      expect(mail.subject).toBe(`NEW BOOKING - ${trip.ref}`);
      expect(mail.body).toContain(`Ref: ${trip.ref}`);
      // A new partner rate is entered net unless the dispatcher says otherwise.
      expect(mail.body).toContain('Partner rate: 150.00€ VAT Excl.');
    });

    // partnerRef is not required to point at a partner, and drivers saved
    // before the email became mandatory may have none — so "no address to
    // draft to" is reachable, and the legacy simply drew no draft in that case.
    it('draws no draft at all when there is no address on file', async () => {
      const client = await createClient();
      const internal = await createDriver('+33699000004');
      await prisma.driver.update({
        where: { ref: internal.ref },
        data: { email: null },
      });
      const created = await request(server())
        .post('/api/trips')
        .set('Cookie', cookie)
        .send({
          ...BASE_TRIP,
          clientRef: client.ref,
          subContractor: true,
          partnerRef: internal.ref,
          partnerRateEur: 150,
        })
        .expect(201);

      const mail = await draft((created.body as TripBody).ref, 'kind=assigned');
      expect(mail.to).toBeNull();
      // The body is still written — the front decides what to do with it.
      expect(mail.body).toContain('Partner rate: 150.00€ VAT Excl.');
    });

    it('writes the cancellation notice signed with the company on file', async () => {
      await request(server())
        .put('/api/company-info')
        .set('Cookie', cookie)
        .send({
          name: 'Cockpit Transport',
          legalName: 'Cockpit Transport SARL',
          street1: '1 Rue de la Paix',
          zipCode: '75002',
          city: 'Paris',
          countryCode: 'FR',
          vatNbr: 'FR12345678901',
          email: 'contact@cockpit.test',
          website: 'https://cockpit.test',
          ownerSurname: 'Dubois',
          ownerName: 'Marc',
          mobile: '+33611111111',
          ownerEmail: 'marc@cockpit.test',
        })
        .expect(200);

      const partner = await createPartner({ phone: '+33699000005' });
      const trip = await farmedOutTrip(partner.ref);

      const mail = await draft(trip.ref, 'kind=cancelled');
      expect(mail.subject).toBe(`CANCELED BOOKING - ${trip.ref}`);
      expect(mail.body).toContain('Status : **Canceled**');
      expect(mail.body.trimEnd().endsWith('Cockpit Transport')).toBe(true);
    });

    // The cancellation draft is read before partnerRef is cleared, but the
    // override exists so the order can't silently produce an empty recipient.
    it('accepts an explicit partnerRef, for a partner the trip no longer holds', async () => {
      const partner = await createPartner({ phone: '+33699000006' });
      const other = await createPartner({
        company: 'Alpine Cars',
        phone: '+33699000007',
        email: 'other@alpine.test',
      });
      const trip = await farmedOutTrip(partner.ref);

      expect(
        (await draft(trip.ref, `kind=cancelled&partnerRef=${other.ref}`)).to,
      ).toBe('other@alpine.test');
    });

    it('rejects an unknown kind', async () => {
      const partner = await createPartner({ phone: '+33699000008' });
      const trip = await farmedOutTrip(partner.ref);

      await request(server())
        .get(`/api/trips/${trip.ref}/subcontract-email?kind=whatever`)
        .set('Cookie', cookie)
        .expect(400);
    });
  });

  // Un-ticking "Sub-contracted" is how a booking is taken back in-house. The
  // client says so by sending an empty partnerRef (legacy quickUpdateTrip,
  // common.js:2795-2802 -> server.js:2436-2440), but "not sub-contracted, yet
  // still farmed out to a partner" is incoherent whatever the payload says:
  // the Partner log lists such a booking and the Bookings row shows the
  // partner as its driver. The invariant is settled here rather than trusted
  // to whichever client sent the PUT.
  describe('taking a sub-contracted booking back in-house', () => {
    async function subContractedTrip() {
      const client = await createClient();
      const partner = await request(server())
        .post('/api/drivers')
        .set('Cookie', cookie)
        .send(
          driverPayload({
            firstName: 'Paul',
            lastName: 'Partner',
            phone: '+33699100001',
            company: 'Riviera Cars',
            email: 'paul@riviera.test',
          }),
        )
        .expect(201);
      const created = await request(server())
        .post('/api/trips')
        .set('Cookie', cookie)
        .send({
          ...BASE_TRIP,
          clientRef: client.ref,
          subContractor: true,
          partnerRef: (partner.body as DriverBody).ref,
          partnerRateEur: 90,
        })
        .expect(201);
      return {
        client,
        trip: created.body as TripBody & { partnerId: string | null },
      };
    }

    it('detaches the partner when the PUT says subContractor is false', async () => {
      const { client, trip } = await subContractedTrip();
      expect(trip.partnerId).not.toBeNull();

      const updated = await request(server())
        .put(`/api/trips/${trip.ref}`)
        .set('Cookie', cookie)
        .send({
          ...BASE_TRIP,
          clientRef: client.ref,
          subContractor: false,
          partnerRef: '',
          partnerRateEur: 90,
        })
        .expect(200);

      const body = (
        updated.body as {
          trip: {
            partnerId: string | null;
            subContractor: boolean;
            partnerRateEur: string | number | null;
          };
        }
      ).trip;
      expect(body.partnerId).toBeNull();
      expect(body.subContractor).toBe(false);
      // What the partner was quoted survives taking the job back: the legacy's
      // payload builder always echoed the rate (tripToPutPayload,
      // common.js:3286-3300) and its edit popup showed the field either way.
      expect(Number(body.partnerRateEur)).toBe(90);
    });

    it('detaches the partner even when the PUT omits partnerRef entirely', async () => {
      const { client, trip } = await subContractedTrip();

      const updated = await request(server())
        .put(`/api/trips/${trip.ref}`)
        .set('Cookie', cookie)
        .send({
          ...BASE_TRIP,
          clientRef: client.ref,
          subContractor: false,
          partnerRateEur: 90,
        })
        .expect(200);

      expect(
        (updated.body as { trip: { partnerId: string | null } }).trip.partnerId,
      ).toBeNull();
    });
  });
});
