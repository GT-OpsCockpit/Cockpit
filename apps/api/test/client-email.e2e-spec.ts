import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { DateTime } from 'luxon';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import { PartnerMailerService } from '../src/common/mailer/partner-mailer.service';
import { WHATSAPP_PROVIDER } from '../src/notifications/whatsapp-provider.interface';
import { GeoService } from '../src/geo/geo.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { RealtimeService } from '../src/realtime/realtime.service';
import { InMemoryWhatsAppProvider } from './utils/in-memory-whatsapp.provider';
import { resetDatabase, TEST_ADMIN } from './utils/reset-db';
import { loginAs } from './utils/auth';
import { listenForTests } from './utils/test-app';

/** Records what would have been emailed; `fail` makes the next sends throw, like an SMTP outage, `failFor` one address only. */
class InMemoryMailer {
  sent: { to: string; subject: string; text: string; html?: string }[] = [];
  fail = false;
  failFor: string | null = null;
  get isConfigured() {
    return true;
  }
  send(
    to: string,
    subject: string,
    text: string,
    html?: string,
  ): Promise<void> {
    if (this.fail || this.failFor === to)
      return Promise.reject(new Error('SMTP down'));
    this.sent.push({ to, subject, text, html });
    return Promise.resolve();
  }
}

interface TrackBody {
  status: string;
  ref: string | null;
  trip: {
    ref: string;
    passengerName: string;
    travel: { label: string; main: string; detail: string | null } | null;
  } | null;
  eta: { label: string; value: string } | null;
}

interface TripBody {
  ref: string;
  tracking: boolean;
  emailConfirmation: boolean;
  clientConfirmationSentAt: string | null;
}

describe('Client email confirmation & tracking link (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let cookie: string;
  const mailer = new InMemoryMailer();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(WHATSAPP_PROVIDER)
      .useValue(new InMemoryWhatsAppProvider())
      .overrideProvider(PartnerMailerService)
      .useValue(mailer)
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await listenForTests(app);
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    jest.restoreAllMocks();
    await resetDatabase(prisma);
    mailer.sent = [];
    mailer.fail = false;
    mailer.failFor = null;
    cookie = await loginAs(app, TEST_ADMIN.email, TEST_ADMIN.password);
  });

  afterAll(async () => {
    await app.close();
  });

  const server = () => app.getHttpServer() as Parameters<typeof request>[0];

  async function createClient(
    email?: string,
    extra: Record<string, unknown> = {},
  ): Promise<{ ref: string }> {
    const res = await request(server())
      .post('/api/clients')
      .set('Cookie', cookie)
      .send({
        clientType: 'INDIVIDUAL',
        contactFirstName: 'Jane',
        contactLastName: 'Doe',
        pocPhone: '+33611111111',
        ...(email ? { email } : {}),
        ...extra,
      })
      .expect(201);
    return res.body as { ref: string };
  }

  // A week ahead: the link of a past booking would already have expired.
  // Mid-morning: a pickup at the hour of the run crossed midnight in the evening, and the ETA then names the day.
  const PICKUP = DateTime.utc()
    .plus({ days: 7 })
    .set({ hour: 10 })
    .startOf('hour')
    .toJSDate();
  PICKUP.setUTCMinutes(30, 0, 0);
  const BASE_TRIP = {
    countryCode: 'FR',
    pickupAt: PICKUP.toISOString(),
    pickupLocation: 'Nice Airport',
    dropoffLocation: 'Cannes',
    service: 'TSF',
    passengerName: 'John Passenger',
    priceEur: 180,
  };

  async function createTrip(
    clientRef: string,
    extra: Record<string, unknown> = {},
  ) {
    const res = await request(server())
      .post('/api/trips')
      .set('Cookie', cookie)
      .send({ ...BASE_TRIP, clientRef, ...extra })
      .expect(201);
    return res.body as TripBody;
  }

  const tokenOf = (text: string) =>
    /\/track\/([A-Za-z0-9_-]+)/.exec(text)?.[1] ?? '';

  it('leaves WhatsApp tracking and the email off unless they are ticked', async () => {
    const client = await createClient('booker@client.test');
    const trip = await createTrip(client.ref);
    expect(trip.tracking).toBe(false);
    expect(trip.emailConfirmation).toBe(false);
    expect(mailer.sent).toHaveLength(0);
  });

  it('emails the account on save: ref as subject, a working, unguessable tracking link', async () => {
    const client = await createClient('booker@client.test');
    const trip = await createTrip(client.ref, { emailConfirmation: true });

    expect(mailer.sent).toHaveLength(1);
    const [mail] = mailer.sent;
    expect(mail.to).toBe('booker@client.test');
    expect(mail.subject).toBe(trip.ref);
    // The link is built on PUBLIC_API_URL, whatever this environment sets.
    const publicUrl = app.get(ConfigService).get<string>('PUBLIC_API_URL');
    expect(mail.text).toContain(`${publicUrl}/track/`);
    const token = tokenOf(mail.text);
    expect(token).toHaveLength(43);
    expect(token).not.toContain(trip.ref);

    const stored = await prisma.trip.findUniqueOrThrow({
      where: { ref: trip.ref },
    });
    expect(stored.clientConfirmationSentAt).not.toBeNull();

    const view = await request(server())
      .get(`/api/client-track/${token}`)
      .expect(200);
    const body = view.body as TrackBody;
    expect(body.status).toBe('ACTIVE');
    expect(body.trip?.ref).toBe(trip.ref);
    expect(body.trip?.passengerName).toBe('John Passenger');
    // Nothing commercial or internal through a public link.
    expect(JSON.stringify(view.body)).not.toMatch(/priceEur|180|pocPhone":"\+/);
  });

  it('tells the client which flight the trip meets: arrival, tail and FBO', async () => {
    const client = await createClient('booker@client.test');
    await createTrip(client.ref, {
      emailConfirmation: true,
      pickupIata: 'NCE',
      tailNbr: 'F-HXYZ',
      fboAddress: 'Signature, Nice',
    });
    // The email says it too, under the route.
    expect(mailer.sent[0].text).toContain(
      '✈ Arrival · Private jet: NCE · Tail F-HXYZ\nFBO: Signature, Nice',
    );
    const view = await request(server())
      .get(`/api/client-track/${tokenOf(mailer.sent[0].text)}`)
      .expect(200);
    expect((view.body as TrackBody).trip?.travel).toEqual({
      label: '✈ Arrival · Private jet',
      main: 'NCE · Tail F-HXYZ',
      detail: 'FBO: Signature, Nice',
    });
  });

  // docs/feature-requests/client-eta.md. Google's driving time is stubbed
  // (30 min, + the 15 min transfer margin). A London account with no city
  // gets the country's zone.
  it('gives the client the ETA of a transfer, in local time and their own, in the email and on the link', async () => {
    jest.spyOn(app.get(GeoService), 'travelMinutes').mockResolvedValue(30);
    const client = await createClient('booker@client.test', {
      countryCode: 'GB',
    });
    const value = (pickup: Date) => {
      const end = DateTime.fromJSDate(pickup).plus({ minutes: 45 });
      return `${end.setZone('Europe/Paris').toFormat('HH:mm')} local time (${end.setZone('Europe/London').toFormat('HH:mm')} London time)`;
    };
    const trip = await createTrip(client.ref, { emailConfirmation: true });
    expect(mailer.sent[0].text).toContain(
      `ETA at destination: ${value(PICKUP)}`,
    );
    const token = tokenOf(mailer.sent[0].text);
    const view = await request(server())
      .get(`/api/client-track/${token}`)
      .expect(200);
    expect((view.body as TrackBody).eta).toEqual({
      label: 'ETA at destination',
      value: value(PICKUP),
    });

    // The Updated email carries the new ETA, not the one before the edit.
    mailer.sent = [];
    const later = new Date(PICKUP.getTime() + 3_600_000);
    await request(server())
      .put(`/api/trips/${trip.ref}`)
      .set('Cookie', cookie)
      .send({
        ...BASE_TRIP,
        clientRef: client.ref,
        emailConfirmation: true,
        pickupAt: later.toISOString(),
      })
      .expect(200);
    expect(mailer.sent[0].subject).toContain('Updated');
    expect(mailer.sent[0].text).toContain(
      `ETA at destination: ${value(later)}`,
    );
  });

  it('gives no ETA for a disposal', async () => {
    const client = await createClient('booker@client.test', {
      countryCode: 'GB',
    });
    await createTrip(client.ref, {
      emailConfirmation: true,
      service: 'ASD',
      hours: 3,
      dropoffLocation: undefined,
    });
    expect(mailer.sent[0].text).not.toContain('ETA');
    expect(mailer.sent[0].text).not.toContain('End of service');
    const view = await request(server())
      .get(`/api/client-track/${tokenOf(mailer.sent[0].text)}`)
      .expect(200);
    expect((view.body as TrackBody).eta).toBeNull();
  });

  // docs/feature-requests/ref-opens-client-tracking.md: the board's ref
  // opens the client's page, creating the link without emailing anyone.
  // docs/feature-requests/event-sticker.md
  describe('the sticker of an Event booking', () => {
    const day = (n: number) =>
      new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
    const eventClient = () =>
      createClient('agency@example.com', {
        clientType: 'EVENT',
        company: 'Grand Prix',
        eventCountry: 'MC',
        eventArea: 'Monaco',
        eventStartDate: day(1),
        eventEndDate: day(20),
      });
    const put = (ref: string, clientRef: string, extra: object) =>
      request(server())
        .put(`/api/trips/${ref}`)
        .set('Cookie', cookie)
        .send({ ...BASE_TRIP, clientRef, emailConfirmation: true, ...extra })
        .expect(200);

    it('reaches the agency: email subject, tracking page, and an update when it changes', async () => {
      const client = await eventClient();
      const trip = await createTrip(client.ref, {
        emailConfirmation: true,
        sticker: ' A12 ',
      });
      expect(mailer.sent[0].subject).toBe(`${trip.ref} – Sticker A12`);

      const page = await request(server())
        .get(`/api/client-track/${tokenOf(mailer.sent[0].text)}`)
        .expect(200);
      expect((page.body as TrackBody).trip).toMatchObject({ sticker: 'A12' });

      await put(trip.ref, client.ref, { sticker: 'A12' });
      expect(mailer.sent).toHaveLength(1);
      await put(trip.ref, client.ref, { sticker: 'B7' });
      expect(mailer.sent[1].subject).toBe(`${trip.ref} – Sticker B7 – Updated`);
    });

    it('is refused past 12 characters, and dropped for any other client', async () => {
      const event = await eventClient();
      await request(server())
        .post('/api/trips')
        .set('Cookie', cookie)
        .send({
          ...BASE_TRIP,
          clientRef: event.ref,
          sticker: '1234567890123',
        })
        .expect(400);
      const other = await createClient();
      expect(await createTrip(other.ref, { sticker: 'A12' })).toMatchObject({
        sticker: null,
      });
    });
  });

  it('gives the dispatcher the tracking link, created on demand and reused by the email', async () => {
    const client = await createClient('booker@client.test');
    const trip = await createTrip(client.ref);
    const tokenFor = async () => {
      const res = await request(server())
        .post(`/api/trips/${trip.ref}/client-track-token`)
        .set('Cookie', cookie)
        .expect(201);
      return (res.body as { token: string }).token;
    };
    const token = await tokenFor();
    expect(token).toHaveLength(43);
    expect(mailer.sent).toHaveLength(0);
    expect(await tokenFor()).toBe(token);
    const view = await request(server())
      .get(`/api/client-track/${token}`)
      .expect(200);
    expect((view.body as TrackBody).trip?.ref).toBe(trip.ref);

    await request(server())
      .put(`/api/trips/${trip.ref}`)
      .set('Cookie', cookie)
      .send({ ...BASE_TRIP, clientRef: client.ref, emailConfirmation: true })
      .expect(200);
    expect(tokenOf(mailer.sent[0].text)).toBe(token);
  });

  it('keeps the tracking link to signed-in users, for a booking that exists', async () => {
    const client = await createClient('booker@client.test');
    const trip = await createTrip(client.ref);
    await request(server())
      .post(`/api/trips/${trip.ref}/client-track-token`)
      .expect(401);
    await request(server())
      .post('/api/trips/R-NOPE-26-1/client-track-token')
      .set('Cookie', cookie)
      .expect(404);
  });

  it('sends nothing when there is no address to send to', async () => {
    const client = await createClient();
    await createTrip(client.ref, { emailConfirmation: true });
    expect(mailer.sent).toHaveLength(0);
  });

  it('emails the POC picked on the booking too, separately and with the same link', async () => {
    const client = await createClient('account@client.test');
    await createTrip(client.ref, {
      emailConfirmation: true,
      pocName: 'Jay',
      pocEmail: 'jay@client.test',
    });
    expect(mailer.sent.map((m) => m.to)).toEqual([
      'account@client.test',
      'jay@client.test',
    ]);
    expect(tokenOf(mailer.sent[1].text)).toBe(tokenOf(mailer.sent[0].text));
  });

  it('sends one email only when the POC has the account address', async () => {
    const client = await createClient('account@client.test');
    await createTrip(client.ref, {
      emailConfirmation: true,
      pocEmail: 'Account@Client.test',
    });
    expect(mailer.sent.map((m) => m.to)).toEqual(['account@client.test']);
  });

  it('emails the POC alone when the account has no main email', async () => {
    const client = await createClient();
    await createTrip(client.ref, {
      emailConfirmation: true,
      pocEmail: 'jay@client.test',
    });
    expect(mailer.sent.map((m) => m.to)).toEqual(['jay@client.test']);
  });

  it('never emails the accounting address, nor a POC that was not picked', async () => {
    const client = await createClient('account@client.test', {
      accountingEmail: 'invoices@client.test',
      pocEmail: 'legacy@client.test',
    });
    // The default POC name ("Jane Doe") is this contact's: still not picked.
    await request(server())
      .post(`/api/clients/${client.ref}/contacts`)
      .set('Cookie', cookie)
      .send({ name: 'Jane Doe', email: 'jane@client.test' })
      .expect(201);
    await createTrip(client.ref, { emailConfirmation: true });
    expect(mailer.sent.map((m) => m.to)).toEqual(['account@client.test']);
  });

  it('confirms the booking to a POC picked after the confirmation went out, and to them only', async () => {
    const client = await createClient('account@client.test');
    const trip = await createTrip(client.ref, {
      emailConfirmation: true,
      pocEmail: 'jay@client.test',
    });
    mailer.sent = [];
    const put = (extra: Record<string, unknown>) =>
      request(server())
        .put(`/api/trips/${trip.ref}`)
        .set('Cookie', cookie)
        .send({
          ...BASE_TRIP,
          clientRef: client.ref,
          emailConfirmation: true,
          ...extra,
        })
        .expect(200);

    await put({ pocEmail: 'kim@client.test' });
    expect(mailer.sent.map((m) => [m.to, m.subject])).toEqual([
      ['kim@client.test', trip.ref],
    ]);

    // A change made in the same edit: an update for who already knew, a
    // confirmation for who didn't.
    mailer.sent = [];
    await put({ pocEmail: 'lee@client.test', paxCount: 3 });
    expect(mailer.sent.map((m) => [m.to, m.subject])).toEqual([
      ['account@client.test', `${trip.ref} – Updated`],
      ['lee@client.test', trip.ref],
    ]);

    // And no POC any more: nobody new to tell.
    mailer.sent = [];
    await put({ paxCount: 3 });
    expect(mailer.sent).toHaveLength(0);
  });

  it('still emails the other address when one fails, and names the one that did', async () => {
    const client = await createClient('account@client.test');
    mailer.failFor = 'account@client.test';
    const res = await request(server())
      .post('/api/trips')
      .set('Cookie', cookie)
      .send({
        ...BASE_TRIP,
        clientRef: client.ref,
        emailConfirmation: true,
        pocEmail: 'jay@client.test',
      })
      .expect(201);
    expect(mailer.sent.map((m) => m.to)).toEqual(['jay@client.test']);
    const { notifyWarning } = res.body as { notifyWarning: string };
    expect(notifyWarning).toContain('(account@client.test) failed to send');
    expect(notifyWarning).not.toContain('jay@client.test');
  });

  it('sends an "Updated" email for a change the client cares about, and nothing for the others', async () => {
    const client = await createClient('booker@client.test');
    const trip = await createTrip(client.ref, { emailConfirmation: true });
    const token = tokenOf(mailer.sent[0].text);

    await request(server())
      .put(`/api/trips/${trip.ref}`)
      .set('Cookie', cookie)
      .send({
        ...BASE_TRIP,
        clientRef: client.ref,
        emailConfirmation: true,
        instructions: 'Name board',
      })
      .expect(200);
    expect(mailer.sent).toHaveLength(1);

    await request(server())
      .put(`/api/trips/${trip.ref}`)
      .set('Cookie', cookie)
      .send({
        ...BASE_TRIP,
        clientRef: client.ref,
        emailConfirmation: true,
        pickupAt: new Date(PICKUP.getTime() + 3_600_000).toISOString(),
      })
      .expect(200);
    expect(mailer.sent).toHaveLength(2);
    expect(mailer.sent[1].subject).toBe(`${trip.ref} – Updated`);
    expect(tokenOf(mailer.sent[1].text)).toBe(token);
  });

  it('sends the confirmation the first time the box is ticked on an existing booking', async () => {
    const client = await createClient('booker@client.test');
    const trip = await createTrip(client.ref);
    await request(server())
      .put(`/api/trips/${trip.ref}`)
      .set('Cookie', cookie)
      .send({ ...BASE_TRIP, clientRef: client.ref, emailConfirmation: true })
      .expect(200);
    expect(mailer.sent.map((m) => m.subject)).toEqual([trip.ref]);
  });

  it('emails the cancellation and the link then shows the booking as cancelled', async () => {
    const client = await createClient('booker@client.test');
    const trip = await createTrip(client.ref, { emailConfirmation: true });
    const token = tokenOf(mailer.sent[0].text);

    await request(server())
      .post(`/api/trips/${trip.ref}/cancel-assignment`)
      .set('Cookie', cookie)
      .send({ cancellationFee: 'FIFTY' })
      .expect(201);
    expect(mailer.sent[1].subject).toBe(`${trip.ref} – Cancelled`);
    expect(mailer.sent[1].text).not.toContain('/track/');

    const view = await request(server())
      .get(`/api/client-track/${token}`)
      .expect(200);
    expect(view.body).toEqual({
      status: 'CANCELLED',
      ref: null,
      trip: null,
      eta: null,
    });
  });

  it('expires the link 72 h after the drop-off', async () => {
    const client = await createClient('booker@client.test');
    const trip = await createTrip(client.ref, { emailConfirmation: true });
    const token = tokenOf(mailer.sent[0].text);
    const stored = await prisma.trip.findUniqueOrThrow({
      where: { ref: trip.ref },
    });

    await prisma.tripStep.create({
      data: {
        tripId: stored.id,
        step: 'DROPPED',
        occurredAt: new Date(Date.now() - 71 * 3_600_000),
      },
    });
    const active = await request(server())
      .get(`/api/client-track/${token}`)
      .expect(200);
    expect((active.body as TrackBody).status).toBe('ACTIVE');

    await prisma.tripStep.updateMany({
      where: { tripId: stored.id, step: 'DROPPED' },
      data: { occurredAt: new Date(Date.now() - 73 * 3_600_000) },
    });
    const view = await request(server())
      .get(`/api/client-track/${token}`)
      .expect(200);
    expect(view.body).toEqual({
      status: 'EXPIRED',
      ref: null,
      trip: null,
      eta: null,
    });
  });

  async function createDriver(): Promise<{ ref: string }> {
    const res = await request(server())
      .post('/api/drivers')
      .set('Cookie', cookie)
      .send({
        countryCode: 'FR',
        firstName: 'Bob',
        lastName: 'Driver',
        phone: '+33622222222',
        email: 'bob@drivers.test',
      })
      .expect(201);
    return res.body as { ref: string };
  }

  it('moves the confirmation to a new customer: the former one is told it is cancelled and loses the link', async () => {
    const former = await createClient('former@client.test');
    const next = await createClient('next@client.test');
    const trip = await createTrip(former.ref, { emailConfirmation: true });
    const formerToken = tokenOf(mailer.sent[0].text);

    const res = await request(server())
      .put(`/api/trips/${trip.ref}`)
      .set('Cookie', cookie)
      .send({ ...BASE_TRIP, clientRef: next.ref, emailConfirmation: true })
      .expect(200);
    const newRef = (res.body as { trip: TripBody }).trip.ref;
    expect(newRef).not.toBe(trip.ref);

    expect(mailer.sent.slice(1).map((m) => [m.to, m.subject])).toEqual([
      ['former@client.test', `${trip.ref} – Cancelled`],
      ['next@client.test', newRef],
    ]);
    await request(server()).get(`/api/client-track/${formerToken}`).expect(404);
    const nextToken = tokenOf(mailer.sent[2].text);
    expect(nextToken).not.toBe(formerToken);
    const view = await request(server())
      .get(`/api/client-track/${nextToken}`)
      .expect(200);
    expect((view.body as TrackBody).ref).toBe(newRef);
  });

  it('signals the old ref too when a change of customer renames the booking, so an open page hears about it', async () => {
    const former = await createClient('former@client.test');
    const next = await createClient('next@client.test');
    const trip = await createTrip(former.ref, { emailConfirmation: true });
    const emit = jest.spyOn(app.get(RealtimeService), 'emitTripChanged');

    await request(server())
      .put(`/api/trips/${trip.ref}`)
      .set('Cookie', cookie)
      .send({ ...BASE_TRIP, clientRef: next.ref, emailConfirmation: true })
      .expect(200);
    expect(emit).toHaveBeenCalledWith(trip.ref);
    emit.mockRestore();
  });

  it('tells the client the booking is back on when a cancelled one gets a driver again', async () => {
    const client = await createClient('booker@client.test');
    const driver = await createDriver();
    const trip = await createTrip(client.ref, { emailConfirmation: true });
    const token = tokenOf(mailer.sent[0].text);
    await request(server())
      .post(`/api/trips/${trip.ref}/cancel-assignment`)
      .set('Cookie', cookie)
      .send({ cancellationFee: 'FIFTY' })
      .expect(201);

    await request(server())
      .put(`/api/trips/${trip.ref}`)
      .set('Cookie', cookie)
      .send({
        ...BASE_TRIP,
        clientRef: client.ref,
        emailConfirmation: true,
        driverRef: driver.ref,
      })
      .expect(200);
    expect(mailer.sent.map((m) => m.subject)).toEqual([
      trip.ref,
      `${trip.ref} – Cancelled`,
      trip.ref,
    ]);
    expect(tokenOf(mailer.sent[2].text)).toBe(token);
    const view = await request(server())
      .get(`/api/client-track/${token}`)
      .expect(200);
    expect((view.body as TrackBody).status).toBe('ACTIVE');
  });

  it('does the same when the driver is given from the planning (/assign)', async () => {
    const client = await createClient('booker@client.test');
    const driver = await createDriver();
    const trip = await createTrip(client.ref, { emailConfirmation: true });
    await request(server())
      .post(`/api/trips/${trip.ref}/cancel-assignment`)
      .set('Cookie', cookie)
      .send({ cancellationFee: 'FIFTY' })
      .expect(201);

    await request(server())
      .patch(`/api/trips/${trip.ref}/assign`)
      .set('Cookie', cookie)
      .send({ driverRef: driver.ref })
      .expect(200);
    expect(mailer.sent.map((m) => m.subject)).toEqual([
      trip.ref,
      `${trip.ref} – Cancelled`,
      trip.ref,
    ]);
  });

  it('still creates the booking when the confirmation fails, and warns the dispatcher', async () => {
    const client = await createClient('booker@client.test');
    mailer.fail = true;
    const res = await request(server())
      .post('/api/trips')
      .set('Cookie', cookie)
      .send({ ...BASE_TRIP, clientRef: client.ref, emailConfirmation: true })
      .expect(201);
    const body = res.body as TripBody & { notifyWarning: string | null };
    expect(body.notifyWarning).toContain(
      'confirmed email to the client (booker@client.test) failed to send',
    );
    expect(body.clientConfirmationSentAt).toBeNull();
  });

  it('404s an unknown token', async () => {
    await request(server())
      .get('/api/client-track/not-a-real-token')
      .expect(404);
  });

  it('still saves the booking when the email fails, and says so', async () => {
    const client = await createClient('booker@client.test');
    const trip = await createTrip(client.ref);
    mailer.fail = true;
    const res = await request(server())
      .put(`/api/trips/${trip.ref}`)
      .set('Cookie', cookie)
      .send({ ...BASE_TRIP, clientRef: client.ref, emailConfirmation: true })
      .expect(200);
    expect((res.body as { notifyWarning: string }).notifyWarning).toContain(
      'confirmed email to the client (booker@client.test) failed to send',
    );
    const stored = await prisma.trip.findUniqueOrThrow({
      where: { ref: trip.ref },
    });
    expect(stored.emailConfirmation).toBe(true);
    expect(stored.clientConfirmationSentAt).toBeNull();
  });
});
