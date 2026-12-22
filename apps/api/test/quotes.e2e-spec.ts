import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './utils/test-app';
import { resetDatabase, TEST_ADMIN } from './utils/reset-db';
import { loginAs } from './utils/auth';
import { PrismaService } from '../src/prisma/prisma.service';

interface QuoteBody {
  ref: string;
  totalHT: string;
  totalTTC: string;
  refPo: string | null;
  netOnly: boolean;
  validUntil: string;
  client: { ref: string };
  lines: { ref: string; category: string; net: number; gross: number }[];
}
interface ErrorBody {
  error: string;
}

const BASE_TRIP = {
  countryCode: 'FR',
  pickupAt: '2027-06-01T14:30:00.000Z',
  pickupLocation: 'Nice Airport',
  dropoffLocation: 'Cannes',
  service: 'TSF',
  passengerName: 'John Passenger',
  priceExVat: true,
};
const EXTRA = {
  description: 'Waiting time',
  quantity: 2,
  unitPriceEur: 10,
  incVat: false,
  vatRate: 0.2,
};

// docs/feature-requests/quote-page.md
describe('Quotes (e2e)', () => {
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
  const get = (path: string) =>
    request(server()).get(path).set('Cookie', cookie);
  const post = (path: string, body: object) =>
    request(server()).post(path).set('Cookie', cookie).send(body);

  async function createClient(lastName = 'Doe'): Promise<string> {
    const res = await post('/api/clients', {
      clientType: 'INDIVIDUAL',
      contactFirstName: 'Jane',
      contactLastName: lastName,
      pocPhone: '+33611111111',
    }).expect(201);
    return (res.body as { ref: string }).ref;
  }

  async function createTrip(clientRef: string, extra: object = {}) {
    const res = await post('/api/trips', {
      ...BASE_TRIP,
      clientRef,
      priceEur: 100,
      ...extra,
    }).expect(201);
    return (res.body as { ref: string }).ref;
  }

  const quote = (tripRefs: string[], more: object = {}) =>
    post('/api/quotes', { tripRefs, validUntil: '2027-07-01', ...more });

  it('quotes bookings like an invoice would, and leaves them to be billed', async () => {
    const client = await createClient();
    const plain = await createTrip(client, { extras: [EXTRA] });
    const other = await createTrip(client, { priceEur: 50 });

    const res = await quote([plain, other], { refPo: ' PO-7 ' }).expect(201);
    const body = res.body as QuoteBody;
    // 100 + 50 at 10 %, and an extra of 20 at 20 %.
    expect(body).toMatchObject({
      ref: `Q-${client}-Q001`,
      netOnly: false,
      totalHT: '170',
      totalTTC: '189',
      refPo: 'PO-7',
      client: { ref: client },
    });
    expect(body.validUntil.slice(0, 10)).toBe('2027-07-01');
    expect(body.lines).toHaveLength(3);
    expect(body.lines).toContainEqual(
      expect.objectContaining({
        ref: plain,
        category: 'Waiting time',
        net: 20,
      }),
    );

    const invoice = await post('/api/invoices', {
      tripRefs: [plain, other],
      clientRef: client,
    }).expect(201);
    expect(invoice.body).toMatchObject({ totalHT: '170', totalTTC: '189' });
  });

  it('stays as it was made when a booking is then deleted', async () => {
    const client = await createClient();
    const ref = await createTrip(client);
    const made = (await quote([ref]).expect(201)).body as QuoteBody;
    await post(`/api/trips/${ref}/cancel-assignment`, {
      cancellationFee: 'FREE',
    }).expect(201);
    expect(await prisma.trip.count()).toBe(0);

    const [listed] = (await get('/api/quotes').expect(200)).body as QuoteBody[];
    expect(listed).toEqual(made);
  });

  it('refuses a mix of accounts, a booking with no price, an invoiced one and an unknown one', async () => {
    const client = await createClient();
    const mine = await createTrip(client);
    const theirs = await createTrip(await createClient('Roe'));
    const unpriced = await createTrip(client, { priceEur: undefined });
    const billed = await createTrip(client);
    await post('/api/invoices', {
      tripRefs: [billed],
      clientRef: client,
    }).expect(201);

    const refusal = async (refs: string[]) =>
      ((await quote(refs).expect(400)).body as ErrorBody).error;
    expect(await refusal([mine, theirs])).toMatch(/single customer or event/);
    expect(await refusal([mine, unpriced])).toContain(unpriced);
    expect(await refusal([mine, billed])).toContain(billed);
    expect(await refusal([mine, 'NOPE'])).toContain('NOPE');
    expect((await get('/api/quotes').expect(200)).body).toEqual([]);
  });

  it('numbers the quotes of each account on their own, never giving a number twice', async () => {
    const client = await createClient();
    const other = await createClient('Roe');
    const mine = await createTrip(client);
    const theirs = await createTrip(other);
    const number = async (tripRef: string) =>
      ((await quote([tripRef]).expect(201)).body as QuoteBody).ref;
    const remove = (ref: string) =>
      request(server()).delete(`/api/quotes/${ref}`).set('Cookie', cookie);

    expect(await number(mine)).toBe(`Q-${client}-Q001`);
    expect(await number(theirs)).toBe(`Q-${other}-Q001`);
    expect(await number(mine)).toBe(`Q-${client}-Q002`);
    await remove(`Q-${client}-Q002`).expect(200);
    await remove(`Q-${client}-Q002`).expect(404);
    expect(await number(mine)).toBe(`Q-${client}-Q003`);
  });

  it('remembers that a quote is in net prices, with the same totals', async () => {
    const ref = await createTrip(await createClient());
    const res = await quote([ref], { netOnly: true }).expect(201);
    expect(res.body).toMatchObject({
      netOnly: true,
      totalHT: '100',
      totalTTC: '110',
    });
  });

  it('keeps an account that has a quote on file', async () => {
    const client = await createClient();
    const ref = await createTrip(client);
    await quote([ref]).expect(201);
    await post(`/api/trips/${ref}/cancel-assignment`, {
      cancellationFee: 'FREE',
    }).expect(201);
    const res = await request(server())
      .delete(`/api/clients/${client}`)
      .set('Cookie', cookie)
      .expect(400);
    expect((res.body as ErrorBody).error).toContain('quotes');
  });

  it('offers the bookings to quote: neither invoiced nor cancelled with a fee', async () => {
    const client = await createClient();
    const open = await createTrip(client);
    const billed = await createTrip(client);
    await post('/api/invoices', {
      tripRefs: [billed],
      clientRef: client,
    }).expect(201);
    const cancelled = await createTrip(client);
    await post(`/api/trips/${cancelled}/cancel-assignment`, {
      cancellationFee: 'FIFTY',
    }).expect(201);

    const res = await get(
      '/api/trips?period=all&category=all&quotable=true',
    ).expect(200);
    expect((res.body as { ref: string }[]).map((t) => t.ref)).toEqual([open]);
    expect((await quote([cancelled]).expect(400)).body).toMatchObject({
      error: expect.stringContaining(cancelled) as string,
    });
  });

  it('hands out what the PDF prints of the company, and nothing about its owner', async () => {
    await prisma.companyInfo.create({
      data: {
        id: 1,
        saved: true,
        name: 'Cockpit',
        legalName: 'Cockpit Test SAS',
        city: 'Nice',
        vatNbr: 'FR00000000000',
        ownerEmail: 'owner@example.test',
        mobile: '+33611111111',
      },
    });
    const body = (await get('/api/quotes/issuer').expect(200)).body as object;
    expect(body).toMatchObject({
      legalName: 'Cockpit Test SAS',
      vatNbr: 'FR00000000000',
    });
    expect(body).not.toHaveProperty('ownerEmail');
    expect(body).not.toHaveProperty('mobile');
  });
});
