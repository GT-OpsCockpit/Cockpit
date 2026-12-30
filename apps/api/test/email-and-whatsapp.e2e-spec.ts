import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { whatsappText } from '@cockpit/shared';
import { createTestApp } from './utils/test-app';
import { driverPayload } from './utils/driver-payload';
import { resetDatabase, TEST_ADMIN } from './utils/reset-db';
import { loginAs } from './utils/auth';
import { PrismaService } from '../src/prisma/prisma.service';
import { PartnerMailerService } from '../src/common/mailer/partner-mailer.service';

interface Draft {
  to: string | null;
  subject: string;
  body: string;
  whatsapp: { name: string; phone: string; linksText: string } | null;
}
interface Notice {
  name: string;
  email: string | null;
  phone: string | null;
  text: string;
}
interface TripBody {
  ref: string;
  dispatched: boolean;
  steps: { step: string }[];
}
interface EditBody {
  trip: TripBody;
  notifyWarning: string | null;
  cancelNotice: Notice | null;
  driverSendRequired: boolean;
}

// docs/feature-requests/email-and-whatsapp.md: with Twilio off, the server
// writes what the dispatcher's own WhatsApp will open with.
describe('Email and WhatsApp (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let cookie: string;
  const mailer = {
    sent: [] as { to: string; subject: string; body: string }[],
    fail: false,
  };

  beforeAll(async () => {
    ({ app } = await createTestApp({
      whatsappOff: true,
      override: (builder) =>
        builder.overrideProvider(PartnerMailerService).useValue({
          isConfigured: true,
          send: (to: string, subject: string, body: string) => {
            if (mailer.fail) return Promise.reject(new Error('SMTP down'));
            mailer.sent.push({ to, subject, body });
            return Promise.resolve();
          },
        }),
    }));
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    mailer.sent = [];
    mailer.fail = false;
    cookie = await loginAs(app, TEST_ADMIN.email, TEST_ADMIN.password);
  });

  afterAll(async () => {
    await app.close();
  });

  const server = () => app.getHttpServer() as Parameters<typeof request>[0];
  const call = async <T>(
    method: 'get' | 'post' | 'put' | 'patch',
    path: string,
    body?: object,
  ): Promise<T> => {
    const res = await request(server())
      [method](`/api/${path}`)
      .set('Cookie', cookie)
      .send(body);
    if (res.status >= 300)
      throw new Error(`${path}: ${res.status} ${res.text}`);
    return res.body as T;
  };

  const driver = (over: Record<string, unknown>) =>
    call<{ ref: string }>('post', 'drivers', driverPayload(over));

  /** What both the creation and the full edit of the test booking send. */
  let clientRef: string;
  const booking = (over: object = {}) => ({
    countryCode: 'FR',
    pickupAt: new Date(Date.now() + 86_400_000).toISOString(),
    pickupLocation: 'Nice Airport',
    dropoffLocation: 'Cannes',
    service: 'TSF',
    passengerName: 'Olivia Smith',
    clientRef,
    partnerRateEur: 180,
    ...over,
  });
  async function trip(over: object) {
    clientRef = (
      await call<{ ref: string }>('post', 'clients', {
        clientType: 'INDIVIDUAL',
        contactFirstName: 'Jane',
        contactLastName: 'Doe',
      })
    ).ref;
    return call<TripBody>('post', 'trips', booking(over));
  }

  describe('a partner', () => {
    it("drafts the chauffeur's WhatsApp with the three links, and no rate once composed", async () => {
      const partner = await driver({ phone: '+33622222222' });
      const { ref } = await trip({
        subContractor: true,
        partnerRef: partner.ref,
      });
      const draft = await call<Draft>(
        'get',
        `trips/${ref}/subcontract-email?kind=assigned`,
      );
      expect(draft.body).toContain('Partner rate: 180.00€');
      expect(draft.whatsapp?.phone).toBe('+33622222222');
      const text = whatsappText(
        draft.subject,
        draft.body,
        draft.whatsapp?.linksText,
      );
      expect(text).toContain('/confirm?t=');
      expect(text).toContain('/decline?t=');
      expect(text).toContain('/track?t=');
      expect(text).not.toMatch(/rate|180/i);

      // The links given beforehand are the ones that work once it is sent.
      await call('post', `trips/${ref}/subcontract-email`, {
        kind: 'assigned',
        subject: draft.subject,
        body: draft.body,
      });
      expect(mailer.sent[0].body).toContain('Partner rate: 180.00€');
      expect(mailer.sent[0].body).toContain(draft.whatsapp!.linksText.trim());
    });

    it("uses a company's mobile, never its landline", async () => {
      const company = (over: object) =>
        call<{ ref: string }>('post', 'partners', {
          companyName: 'Alpine Cars',
          contactName: 'Marc Keller',
          email: 'dispatch@example.com',
          phone: '+33493000000',
          countryCode: 'FR',
          area: 'Nice',
          ...over,
        });
      const draftFor = async (directPartnerRef: string) => {
        const { ref } = await trip({ subContractor: true, directPartnerRef });
        return call<Draft>(
          'get',
          `trips/${ref}/subcontract-email?kind=assigned`,
        );
      };
      const withMobile = await company({ mobile: '+33612345678' });
      expect((await draftFor(withMobile.ref)).whatsapp?.phone).toBe(
        '+33612345678',
      );
      const landlineOnly = await company({ companyName: 'Riviera Cars' });
      expect((await draftFor(landlineOnly.ref)).whatsapp).toBeNull();
    });

    it('hands over the cancellation notice, emailed or not', async () => {
      const partner = await driver({
        phone: '+33622222222',
        email: 'partner.driver@example.com',
      });
      const farmed = { subContractor: true, partnerRef: partner.ref };
      const first = await trip(farmed);
      const { cancelNotice } = await call<EditBody>(
        'post',
        `trips/${first.ref}/cancel-assignment`,
        {},
      );
      expect(cancelNotice).toMatchObject({
        email: 'partner.driver@example.com',
        phone: '+33622222222',
      });
      expect(cancelNotice?.text).toContain('CANCELED BOOKING');
      expect(cancelNotice?.text).toContain('*Canceled*');

      const second = await trip(farmed);
      mailer.fail = true;
      const failed = await call<EditBody>(
        'post',
        `trips/${second.ref}/cancel-assignment`,
        {},
      );
      expect(failed.cancelNotice).toMatchObject({
        email: null,
        phone: '+33622222222',
      });
      expect(failed.notifyWarning).toContain('SMTP down');
    });
  });

  describe('an own driver', () => {
    const paul = {
      email: 'paul@example.com',
      phone: '+33622222222',
      firstName: 'Paul',
    };
    const lea = { email: 'lea@example.com', phone: '+33633333333' };

    async function sentTrip() {
      const own = await driver(paul);
      const { ref } = await trip({ driverRef: own.ref });
      await call('post', `trips/${ref}/dispatch-driver`);
      return { ref, driverRef: own.ref };
    }

    it('drafts the job with their link, then emails what was reviewed and marks it Sent', async () => {
      const own = await driver(paul);
      const { ref } = await trip({ driverRef: own.ref });
      const draft = await call<Draft>(
        'get',
        `trips/${ref}/dispatch-driver?kind=assigned`,
      );
      expect(draft).toMatchObject({
        to: 'paul@example.com',
        subject: `NEW BOOKING - ${ref}`,
        whatsapp: { phone: '+33622222222' },
      });
      expect(draft.body).toContain(`/driver/${ref}`);
      const updated = await call<Draft>(
        'get',
        `trips/${ref}/dispatch-driver?kind=updated`,
      );
      expect(updated.subject).toBe(`UPDATED BOOKING - ${ref}`);
      expect(updated.body).toContain('has been updated');

      const sent = await call<TripBody>(
        'post',
        `trips/${ref}/dispatch-driver`,
        {
          subject: draft.subject,
          body: 'As reviewed',
        },
      );
      expect(mailer.sent).toEqual([
        { to: 'paul@example.com', subject: draft.subject, body: 'As reviewed' },
      ]);
      expect(sent.dispatched).toBe(true);
    });

    it('is not marked Sent when the email fails', async () => {
      const own = await driver(paul);
      const { ref } = await trip({ driverRef: own.ref });
      mailer.fail = true;
      await expect(
        call('post', `trips/${ref}/dispatch-driver`, {
          subject: 'S',
          body: 'B',
        }),
      ).rejects.toThrow('SMTP down');
      expect(
        (await prisma.trip.findUniqueOrThrow({ where: { ref } })).dispatched,
      ).toBe(false);
    });

    it('asks to send again once a sent job is edited, not before it was sent', async () => {
      const own = await driver(paul);
      const { ref } = await trip({ driverRef: own.ref });
      const edit = (dropoffLocation: string) =>
        call<EditBody>(
          'put',
          `trips/${ref}`,
          booking({ driverRef: own.ref, dropoffLocation }),
        );
      expect((await edit('Antibes')).driverSendRequired).toBe(false);
      await call('post', `trips/${ref}/dispatch-driver`);
      const edited = await edit('Monaco');
      expect(edited.driverSendRequired).toBe(true);
      expect(edited.cancelNotice).toBeNull();
    });

    it('is told when a sent job goes to someone else, from the Planning or the form', async () => {
      const other = await driver(lea);
      const first = await sentTrip();
      const moved = await call<EditBody>('patch', `trips/${first.ref}/assign`, {
        driverRef: other.ref,
      });
      expect(moved.cancelNotice).toMatchObject({
        email: 'paul@example.com',
        phone: '+33622222222',
      });
      expect(moved.cancelNotice?.text).toContain('has been cancelled');
      expect(mailer.sent.map((m) => m.to)).toEqual(['paul@example.com']);

      await call('post', `trips/${first.ref}/dispatch-driver`);
      const back = await call<EditBody>(
        'put',
        `trips/${first.ref}`,
        booking({ driverRef: first.driverRef }),
      );
      expect(back.cancelNotice?.email).toBe('lea@example.com');
      expect(back.driverSendRequired).toBe(true);
    });

    it('is told when a sent job is cancelled, and hears nothing of one never sent', async () => {
      const { ref, driverRef } = await sentTrip();
      const cancelled = await call<EditBody>(
        'post',
        `trips/${ref}/cancel-assignment`,
        {},
      );
      expect(cancelled.cancelNotice?.email).toBe('paul@example.com');

      mailer.sent = [];
      const unsent = await trip({ driverRef });
      const quiet = await call<EditBody>(
        'post',
        `trips/${unsent.ref}/cancel-assignment`,
        {},
      );
      expect(quiet.cancelNotice).toBeNull();
      expect(mailer.sent).toEqual([]);
    });
  });
});
