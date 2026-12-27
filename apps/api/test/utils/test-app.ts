import { INestApplication } from '@nestjs/common';
import { Test, TestingModuleBuilder } from '@nestjs/testing';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/bootstrap';
import { WHATSAPP_PROVIDER } from '../../src/notifications/whatsapp-provider.interface';
import { InMemoryWhatsAppProvider } from './in-memory-whatsapp.provider';

export interface TestApp {
  app: INestApplication;
  whatsapp: InMemoryWhatsAppProvider;
}

/**
 * One port for the whole suite, on 127.0.0.1 only. Left to itself, supertest
 * opens a new one per request on every interface, and macOS lets it take a
 * number another app already listens to on 127.0.0.1: that app then answered
 * in our place, now and then (a 404 on a create).
 */
export async function listenForTests(app: INestApplication): Promise<void> {
  await app.listen(0, '127.0.0.1');
}

/**
 * Boots a real Nest app (same wiring as main.ts) against the test database, with Twilio replaced by an in-memory double.
 * `whatsappOff`: no provider at all, as with WHATSAPP_ENABLED=false.
 * `override` swaps further providers for a spec that needs to (e.g. a mailer that records instead of failing without SMTP).
 */
export async function createTestApp({
  whatsappOff = false,
  override = (builder: TestingModuleBuilder) => builder,
} = {}): Promise<TestApp> {
  const whatsapp = new InMemoryWhatsAppProvider();
  const moduleRef = await override(
    Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(WHATSAPP_PROVIDER)
      .useFactory({ factory: () => (whatsappOff ? null : whatsapp) }),
  ).compile();

  const app = moduleRef.createNestApplication();
  configureApp(app);
  await listenForTests(app);
  return { app, whatsapp };
}
