import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/bootstrap';
import { WHATSAPP_PROVIDER } from '../../src/notifications/whatsapp-provider.interface';
import { InMemoryWhatsAppProvider } from './in-memory-whatsapp.provider';

export interface TestApp {
  app: INestApplication;
  whatsapp: InMemoryWhatsAppProvider;
}

/** Boots a real Nest app (same wiring as main.ts) against the test database, with Twilio replaced by an in-memory double. */
export async function createTestApp(): Promise<TestApp> {
  const whatsapp = new InMemoryWhatsAppProvider();
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  })
    .overrideProvider(WHATSAPP_PROVIDER)
    .useValue(whatsapp)
    .compile();

  const app = moduleRef.createNestApplication();
  configureApp(app);
  // Listening here, on 127.0.0.1, rather than letting supertest open a port per
  // request on every interface: the OS may then hand out a port another local
  // app already holds on 127.0.0.1, and that app answers the test instead.
  await app.listen(0, '127.0.0.1');
  return { app, whatsapp };
}
