import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './utils/test-app';

/** The images the partner and chauffeur link pages show in their header. */
describe('Brand images (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    ({ app } = await createTestApp());
  });

  afterAll(async () => {
    await app.close();
  });

  const server = () => app.getHttpServer() as Parameters<typeof request>[0];

  it('serves the photo and the logos without a session, cached', async () => {
    const photo = await request(server())
      .get('/api/brand/cockpit-photo.jpg')
      .expect(200);
    expect(photo.headers['content-type']).toBe('image/jpeg');
    expect(photo.headers['cache-control']).toContain('max-age');
    for (const file of ['cockpit-logo-gold.png', 'company-logo-white.png']) {
      const logo = await request(server())
        .get(`/api/brand/${file}`)
        .expect(200);
      expect(logo.headers['content-type']).toBe('image/png');
    }
  });

  it('serves nothing else', async () => {
    await request(server()).get('/api/brand/nope.png').expect(404);
    await request(server()).get('/api/brand/..%2Fpackage.json').expect(404);
  });
});
