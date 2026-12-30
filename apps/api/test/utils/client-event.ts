import request from 'supertest';

export interface TestEvent {
  ref: string;
  client: { ref: string };
  places: { id: string }[];
}

/**
 * An event with one place, for a client made for it unless `clientRef` names
 * one. Dates default to a range in the future: a record can only be linked to
 * an event that hasn't ended.
 */
export async function createTestEvent(
  server: Parameters<typeof request>[0],
  cookie: string,
  {
    name = 'Grand Prix',
    clientRef,
    client = {},
    ...place
  }: {
    name?: string;
    clientRef?: string;
    client?: Record<string, unknown>;
    countryCode?: string;
    area?: string;
    startDate?: string;
    endDate?: string;
  } = {},
): Promise<TestEvent> {
  let account = clientRef;
  if (!account) {
    const made = await request(server)
      .post('/api/clients')
      .set('Cookie', cookie)
      .send({
        clientType: 'COMPANY',
        company: 'Event Agency',
        pocPhone: '+33611111111',
        ...client,
      })
      .expect(201);
    account = (made.body as { ref: string }).ref;
  }
  const res = await request(server)
    .post('/api/client-events')
    .set('Cookie', cookie)
    .send({
      clientRef: account,
      name,
      places: [
        {
          countryCode: 'MC',
          area: 'Monaco',
          startDate: '2099-05-20',
          endDate: '2099-05-24',
          ...place,
        },
      ],
    })
    .expect(201);
  return res.body as TestEvent;
}
