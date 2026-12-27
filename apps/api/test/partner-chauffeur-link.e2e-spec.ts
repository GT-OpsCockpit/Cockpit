import { PARTNER_LINK_TEST_SECRET as SECRET } from './utils/partner-link-secret';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { driverPayload } from './utils/driver-payload';
import { resetDatabase, TEST_ADMIN } from './utils/reset-db';
import { loginAs } from './utils/auth';
import { PrismaService } from '../src/prisma/prisma.service';
import { PartnerMailerService } from '../src/common/mailer/partner-mailer.service';
import { signPartnerLink } from '../src/trips/partner-link.util';
import { createTestApp } from './utils/test-app';

// The chauffeur link of a sub-contracted trip (partner email, "Chauffeur
// booking status tracking"): the partner forwards it to whoever drives, who
// needs no account. See docs/feature-requests/driver-app-sign-in.md.

const inDays = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString();

describe('Partner chauffeur link (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let cookie: string;
  const mailer = { sent: [] as { to: string; html?: string }[] };

  beforeAll(async () => {
    ({ app } = await createTestApp({
      override: (builder) =>
        builder.overrideProvider(PartnerMailerService).useValue({
          isConfigured: true,
          send: (
            to: string,
            _subject: string,
            _body: string,
            html?: string,
          ) => {
            mailer.sent.push({ to, html });
            return Promise.resolve();
          },
        }),
    }));
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    mailer.sent = [];
    cookie = await loginAs(app, TEST_ADMIN.email, TEST_ADMIN.password);
  });

  afterAll(async () => {
    await app.close();
  });

  const server = () => app.getHttpServer() as Parameters<typeof request>[0];

  /** A trip sub-contracted to a partner's driver, and its chauffeur link. */
  async function partnerTrip(
    pickupAt = inDays(1),
  ): Promise<{ ref: string; partnerRef: string; url: string }> {
    const partner = await request(server())
      .post('/api/drivers')
      .set('Cookie', cookie)
      .send(driverPayload({ email: 'partner.driver@example.com' }))
      .expect(201);
    const partnerRef = (partner.body as { ref: string }).ref;
    const client = await request(server())
      .post('/api/clients')
      .set('Cookie', cookie)
      .send({
        clientType: 'INDIVIDUAL',
        contactFirstName: 'Jane',
        contactLastName: 'Doe',
      })
      .expect(201);
    const created = await request(server())
      .post('/api/trips')
      .set('Cookie', cookie)
      .send({
        countryCode: 'FR',
        pickupAt,
        pickupLocation: 'Nice Airport',
        dropoffLocation: 'Cannes',
        service: 'TSF',
        passengerName: 'Olivia Smith',
        clientRef: (client.body as { ref: string }).ref,
        subContractor: true,
        partnerRef,
      })
      .expect(201);
    const ref = (created.body as { ref: string }).ref;
    const token = signPartnerLink(SECRET, ref, `${partnerRef}:track`, '');
    return {
      ref,
      partnerRef,
      url: `/api/partner-links/${ref}/track?t=${token}`,
    };
  }

  const stepUrl = (url: string) => url.replace('/track?', '/track/step?');

  it('runs the same steps as the driver app, On the way included', async () => {
    const { ref, url } = await partnerTrip();
    const page = await request(server()).get(url).expect(200);
    expect(page.text).toContain('On the way');

    for (const step of [
      'ACCEPTED',
      'ENROUTE',
      'ARRIVED',
      'ONBOARD',
      'DROPPED',
    ]) {
      await request(server()).post(stepUrl(url)).send({ step }).expect(201);
    }
    const steps = await prisma.tripStep.findMany({ where: { trip: { ref } } });
    expect(steps.map((s) => s.step)).toEqual(
      expect.arrayContaining([
        'ACCEPTED',
        'ENROUTE',
        'ARRIVED',
        'ONBOARD',
        'DROPPED',
      ]),
    );
  });

  it('shows a red Cancelled banner once the trip is cancelled, paid or free, and takes no more steps', async () => {
    for (const cancellationFee of ['FIFTY', undefined]) {
      await resetDatabase(prisma);
      cookie = await loginAs(app, TEST_ADMIN.email, TEST_ADMIN.password);
      const { ref, url } = await partnerTrip();
      await request(server())
        .post(`/api/trips/${ref}/cancel-assignment`)
        .set('Cookie', cookie)
        .send(cancellationFee ? { cancellationFee } : {})
        .expect(201);

      const page = await request(server()).get(url).expect(200);
      expect(page.text).toContain('class="cancelled"');
      expect(page.text).toContain('Cancelled');
      expect(page.text).toContain('Olivia Smith');
      expect(page.text).not.toContain('no longer valid');
      await request(server())
        .post(stepUrl(url))
        .send({ step: 'ACCEPTED' })
        .expect(404);
    }
  });

  it('stops working, without the banner, once the trip is given to another partner', async () => {
    const { ref, url } = await partnerTrip();
    const other = await request(server())
      .post('/api/drivers')
      .set('Cookie', cookie)
      .send(driverPayload({ phone: '+33633333333' }))
      .expect(201);
    await prisma.trip.update({
      where: { ref },
      data: {
        partnerId: (
          await prisma.driver.findUniqueOrThrow({
            where: { ref: (other.body as { ref: string }).ref },
          })
        ).id,
      },
    });
    const page = await request(server()).get(url).expect(200);
    expect(page.text).toContain('no longer valid');
    expect(page.text).not.toContain('class="cancelled"');
  });

  it('marks the trip Sent when the partner email goes out, so a registered partner driver gets it in the app', async () => {
    const { ref, partnerRef } = await partnerTrip();
    await request(server())
      .post(`/api/trips/${ref}/subcontract-email`)
      .set('Cookie', cookie)
      .send({
        kind: 'assigned',
        partnerRef,
        subject: ref,
        body: 'New booking',
      })
      .expect(201);
    expect(mailer.sent).toHaveLength(1);
    expect(mailer.sent[0].html).toContain('/track?t=');

    const asked = await request(server())
      .post('/api/driver-auth/request-code')
      .send({ email: 'partner.driver@example.com' })
      .expect(201);
    const signed = await request(server())
      .post('/api/driver-auth/verify')
      .send({
        email: 'partner.driver@example.com',
        code: (asked.body as { devCode: string }).devCode,
      })
      .expect(201);
    const trips = await request(server())
      .get('/api/driver-app/trips')
      .set(
        'Authorization',
        `Bearer ${(signed.body as { token: string }).token}`,
      )
      .expect(200);
    expect((trips.body as { ref: string }[]).map((t) => t.ref)).toEqual([ref]);
  });
});
