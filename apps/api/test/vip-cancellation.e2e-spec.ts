import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DateTime } from 'luxon';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import { PartnerMailerService } from '../src/common/mailer/partner-mailer.service';
import { WHATSAPP_PROVIDER } from '../src/notifications/whatsapp-provider.interface';
import { PrismaService } from '../src/prisma/prisma.service';
import { InMemoryWhatsAppProvider } from './utils/in-memory-whatsapp.provider';
import { resetDatabase, TEST_ADMIN } from './utils/reset-db';
import { loginAs } from './utils/auth';
import { listenForTests } from './utils/test-app';

interface Mail {
  to: string;
  subject: string;
  text: string;
  cc?: string;
}

/** Records what would have been emailed; `fail` is an SMTP outage. */
class InMemoryMailer {
  sent: Mail[] = [];
  fail = false;
  get isConfigured() {
    return true;
  }
  send(
    to: string,
    subject: string,
    text: string,
    _html?: string,
    _attachments?: unknown[],
    cc?: string,
  ): Promise<void> {
    if (this.fail) return Promise.reject(new Error('SMTP down'));
    this.sent.push({ to, subject, text, cc });
    return Promise.resolve();
  }
}

interface SaveBody {
  trip: { ref: string; vipEmailSentAt: string | null };
  notifyWarning: string | null;
  vipCancellation: {
    providerId: string;
    to: string;
    subject: string;
    body: string;
  } | null;
}

describe('VIP Meet & Greet cancellation (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let cookie: string;
  let clientRef: string;
  let vip: string;
  let otherVip: string;
  const mailer = new InMemoryMailer();
  const server = () => app.getHttpServer() as Parameters<typeof request>[0];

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

  const createProvider = async (name: string, email: string) =>
    (
      await prisma.vipProvider.create({
        data: {
          name,
          email,
          phone: '+33100000000',
          countryCode: 'FR',
          rates: {
            create: {
              airportIata: 'CDG',
              baseRate: 100,
              paxIncluded: 2,
              luggageIncluded: 2,
              extraPaxRate: 10,
              extraLuggageRate: 5,
              markUpPercent: 10,
            },
          },
        },
      })
    ).id;

  beforeEach(async () => {
    await resetDatabase(prisma);
    await prisma.vipProvider.deleteMany();
    mailer.sent = [];
    mailer.fail = false;
    cookie = await loginAs(app, TEST_ADMIN.email, TEST_ADMIN.password);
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
    clientRef = (client.body as { ref: string }).ref;
    vip = await createProvider('Paris VIP', 'vip@provider.test');
    otherVip = await createProvider('Other VIP', 'other@provider.test');
  });

  afterAll(async () => {
    await prisma.trip.deleteMany();
    await prisma.vipProvider.deleteMany();
    await app.close();
  });

  const details = (vipProviderId?: string) => ({
    clientRef,
    countryCode: 'FR',
    pickupAt: DateTime.utc()
      .plus({ days: 7 })
      .set({ hour: 10 })
      .startOf('hour')
      .toISO(),
    pickupLocation: 'Paris CDG Airport',
    dropoffLocation: 'Paris',
    pickupIata: 'CDG',
    flightNumber: 'AF1234',
    service: 'TSF',
    passengerName: 'Alice Martin',
    paxCount: 2,
    priceEur: 180,
    ...(vipProviderId && { vipProviderId, luggageCount: 2 }),
  });

  async function book({ requested = true } = {}): Promise<string> {
    const res = await request(server())
      .post('/api/trips')
      .set('Cookie', cookie)
      .send(details(vip))
      .expect(201);
    const { ref } = res.body as { ref: string };
    if (requested) {
      await request(server())
        .post(`/api/trips/${ref}/vip-email`)
        .set('Cookie', cookie)
        .send({ subject: 'Request', body: 'Please' })
        .expect(201);
    }
    mailer.sent.length = 0;
    return ref;
  }

  const save = async (ref: string, vipProviderId?: string) =>
    (
      await request(server())
        .put(`/api/trips/${ref}`)
        .set('Cookie', cookie)
        .send(details(vipProviderId))
        .expect(200)
    ).body as SaveBody;

  const sendDraft = (ref: string, providerId: string) =>
    request(server())
      .post(`/api/trips/${ref}/vip-cancellation`)
      .set('Cookie', cookie)
      .send({ providerId, subject: 'CANCELLED', body: 'Cancelled, sorry.' });

  const cancel = async (ref: string, cancellationFee: string) =>
    (
      await request(server())
        .post(`/api/trips/${ref}/cancel-assignment`)
        .set('Cookie', cookie)
        .send({ cancellationFee })
        .expect(201)
    ).body as { notifyWarning: string | null };

  it('unticked: gives the draft to review, and sends nothing by itself', async () => {
    const ref = await book();
    const saved = await save(ref);
    expect(saved.vipCancellation).toMatchObject({
      providerId: vip,
      to: 'vip@provider.test',
      subject: `CANCELLED - VIP MEET & GREET - ${ref} - CDG`,
    });
    expect(saved.vipCancellation?.body).toContain('Alice Martin');
    expect(saved.trip.vipEmailSentAt).toBeNull();
    expect(mailer.sent).toHaveLength(0);

    await sendDraft(ref, vip).expect(201);
    expect(mailer.sent).toHaveLength(1);
    expect(mailer.sent[0]).toMatchObject({
      to: 'vip@provider.test',
      subject: 'CANCELLED',
      text: 'Cancelled, sorry.',
    });
  });

  it('gives a draft to the former company when another one takes over', async () => {
    const ref = await book();
    const saved = await save(ref, otherVip);
    expect(saved.vipCancellation?.to).toBe('vip@provider.test');
    expect(saved.trip.vipEmailSentAt).toBeNull();
  });

  it('gives no draft when the service stays, or was never requested', async () => {
    const kept = await book();
    expect((await save(kept, vip)).vipCancellation).toBeNull();
    const never = await book({ requested: false });
    expect((await save(never)).vipCancellation).toBeNull();
  });

  it('refuses to cancel the company the booking still uses, and needs a sign-in', async () => {
    const ref = await book();
    await sendDraft(ref, vip).expect(400);
    await request(server())
      .post(`/api/trips/${ref}/vip-cancellation`)
      .send({ providerId: vip, subject: 'x', body: 'x' })
      .expect(401);
    expect(mailer.sent).toHaveLength(0);
  });

  it.each(['FREE', 'FIFTY'])(
    'a booking cancelled (%s) tells the VIP company at once',
    async (fee) => {
      const ref = await book();
      expect((await cancel(ref, fee)).notifyWarning).toBeNull();
      expect(mailer.sent.map((m) => [m.to, m.subject])).toEqual([
        ['vip@provider.test', `CANCELLED - VIP MEET & GREET - ${ref} - CDG`],
      ]);
    },
  );

  it('tells it once, and not at all when it was never asked', async () => {
    const ref = await book();
    await cancel(ref, 'FIFTY');
    await cancel(ref, 'FREE');
    expect(mailer.sent).toHaveLength(1);
    const never = await book({ requested: false });
    await cancel(never, 'FREE');
    expect(mailer.sent).toHaveLength(0);
  });

  it('says so when the email failed, and tries again on the next cancellation', async () => {
    const ref = await book();
    mailer.fail = true;
    expect((await cancel(ref, 'FIFTY')).notifyWarning).toContain('VIP M&G');
    mailer.fail = false;
    await cancel(ref, 'FIFTY');
    expect(mailer.sent).toHaveLength(1);
  });
});
