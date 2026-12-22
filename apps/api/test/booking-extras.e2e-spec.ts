import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { loginAs } from './utils/auth';
import { resetDatabase, TEST_ADMIN } from './utils/reset-db';
import { createTestApp } from './utils/test-app';

interface LineBody {
  description: string;
  quantity: string;
  unitPriceEur: string;
  incVat: boolean;
  vatRate: string;
}
interface TripBody {
  ref: string;
  extras: (LineBody & { payout: LineBody | null })[];
}
interface InvoiceBody {
  totalHT: string;
  totalTTC: string;
  trips: { trip: TripBody }[];
}

const WAITING = {
  description: 'Waiting time',
  quantity: 2,
  unitPriceEur: 50,
  incVat: false,
  vatRate: 0.1,
};
const SEAT = {
  description: 'Child seat',
  quantity: 1,
  unitPriceEur: 24,
  incVat: true,
  vatRate: 0.2,
};

// docs/feature-requests/booking-extras.md
describe('Booking extras (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let cookie: string;
  let clientRef: string;

  beforeAll(async () => {
    ({ app } = await createTestApp());
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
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
  });

  afterAll(async () => {
    await app.close();
  });

  const server = () => app.getHttpServer() as Parameters<typeof request>[0];
  const payload = (over: object = {}) => ({
    countryCode: 'FR',
    pickupAt: new Date(Date.now() + 2 * 86_400_000).toISOString(),
    pickupLocation: 'Nice Airport',
    dropoffLocation: 'Cannes',
    service: 'TSF',
    passengerName: 'John Passenger',
    clientRef,
    priceEur: 150,
    ...over,
  });
  const create = (over: object = {}) =>
    request(server())
      .post('/api/trips')
      .set('Cookie', cookie)
      .send(payload(over));
  const put = (ref: string, over: object = {}, as = cookie) =>
    request(server())
      .put(`/api/trips/${ref}`)
      .set('Cookie', as)
      .send(payload(over));
  const extrasOf = async (ref: string) => {
    const list = await request(server())
      .get('/api/trips?period=all')
      .set('Cookie', cookie)
      .expect(200);
    const trip = (list.body as TripBody[]).find((t) => t.ref === ref)!;
    return trip.extras.map((e) => ({
      description: e.description,
      total: Number(e.quantity) * Number(e.unitPriceEur),
      payout: e.payout && Number(e.payout.unitPriceEur),
    }));
  };

  it('saves the lines in order with their payout, keeps them when left out, replaces and clears them', async () => {
    const created = await create({
      extras: [{ ...WAITING, payout: { ...WAITING, unitPriceEur: 30 } }, SEAT],
    }).expect(201);
    const { ref } = created.body as TripBody;
    const saved = [
      { description: 'Waiting time', total: 100, payout: 30 },
      { description: 'Child seat', total: 24, payout: null },
    ];
    expect(await extrasOf(ref)).toEqual(saved);

    await put(ref, { instructions: 'Gate B' }).expect(200);
    expect(await extrasOf(ref)).toEqual(saved);

    await put(ref, { extras: [SEAT] }).expect(200);
    expect(await extrasOf(ref)).toEqual([saved[1]]);

    await put(ref, { extras: [] }).expect(200);
    expect(await extrasOf(ref)).toEqual([]);
  });

  it('bills each extra on the invoice with its own VAT, and never the payout', async () => {
    const created = await create({
      extras: [{ ...WAITING, payout: { ...WAITING, unitPriceEur: 30 } }, SEAT],
    }).expect(201);
    const { ref } = created.body as TripBody;
    const res = await request(server())
      .post('/api/invoices')
      .set('Cookie', cookie)
      .send({ tripRefs: [ref], clientRef })
      .expect(201);
    const invoice = res.body as InvoiceBody;
    // 150 + 100 + 20 net; 165 + 110 + 24 gross.
    expect(Number(invoice.totalHT)).toBe(270);
    expect(Number(invoice.totalTTC)).toBe(299);
    expect(
      invoice.trips[0].trip.extras.map((extra) => extra.description),
    ).toEqual(['Waiting time', 'Child seat']);
    // The invoice is what the customer gets: no partner cost in it.
    expect(invoice.trips[0].trip.extras[0]).not.toHaveProperty('payout');
  });

  it('asks the admin’s password to change an extra or a payout once the trip is completed', async () => {
    const created = await create({ extras: [WAITING] }).expect(201);
    const { ref } = created.body as TripBody;
    await request(server())
      .post(`/api/trips/${ref}/notify`)
      .send({ step: 'DROPPED' })
      .expect(201);

    await put(ref, { extras: [WAITING] }).expect(200);
    const changed = { extras: [{ ...WAITING, payout: WAITING }] };
    const refused = await put(ref, changed);
    expect(refused.status).toBeGreaterThanOrEqual(400);
    expect((await extrasOf(ref))[0].payout).toBeNull();
    await put(ref, {
      ...changed,
      adminPassword: TEST_ADMIN.password,
    }).expect(200);
    expect((await extrasOf(ref))[0].payout).toBe(50);
  });

  it('refuses a dispatcher changing the extras of a saved booking, as for its price', async () => {
    const created = await create({ extras: [WAITING] }).expect(201);
    const { ref } = created.body as TripBody;
    await request(server())
      .post('/api/users')
      .set('Cookie', cookie)
      .send({
        email: 'dispatcher@test.local',
        password: 'dispatcher-password',
        role: 'DISPATCHER',
        firstName: 'Test',
        lastName: 'Dispatcher',
        phone: '+33600000010',
      })
      .expect(201);
    const dispatcher = await loginAs(
      app,
      'dispatcher@test.local',
      'dispatcher-password',
    );
    await put(ref, { extras: [] }, dispatcher).expect(403);
    await put(ref, { extras: [WAITING] }, dispatcher).expect(200);
  });

  it.each([
    ['no description', { description: ' ' }],
    ['no quantity', { quantity: 0 }],
    ['a negative price', { unitPriceEur: -5 }],
    ['an unknown VAT rate', { vatRate: 0.15 }],
  ])('refuses a line with %s, on an extra or on its payout', async (_, bad) => {
    await create({ extras: [{ ...WAITING, ...bad }] }).expect(400);
    await create({
      extras: [{ ...WAITING, payout: { ...WAITING, ...bad } }],
    }).expect(400);
  });
});
