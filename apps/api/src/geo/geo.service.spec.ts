import {
  BadGatewayException,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { GeoService } from './geo.service';
import { PrismaService } from '../prisma/prisma.service';
import { ConfigService } from '@nestjs/config';
import { EnvironmentVariables } from '../config/env.validation';

function makeConfig(overrides: Record<string, unknown> = {}) {
  const values: Record<string, unknown> = {
    NOMINATIM_USER_AGENT: 'Test/1.0',
    FLIGHTSTATS_APP_ID: undefined,
    FLIGHTSTATS_APP_KEY: undefined,
    ...overrides,
  };
  return {
    get: (key: string) => values[key],
  } as unknown as ConfigService<EnvironmentVariables, true>;
}

function mockFetch(
  impl: (...args: unknown[]) => unknown,
): jest.Mock<unknown, unknown[]> {
  const mock = jest.fn(impl);
  global.fetch = mock as unknown as typeof fetch;
  return mock;
}

describe('GeoService', () => {
  const originalFetch = global.fetch;
  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  describe('geocodeTz', () => {
    it('rejects a blank query', async () => {
      const service = new GeoService({} as PrismaService, makeConfig());
      await expect(service.geocodeTz('  ')).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('returns 404 when Nominatim finds nothing', async () => {
      mockFetch(() =>
        Promise.resolve({ ok: true, json: () => Promise.resolve([]) }),
      );
      const service = new GeoService({} as PrismaService, makeConfig());
      await expect(service.geocodeTz('nowhere')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('returns 502 when the Nominatim call fails', async () => {
      mockFetch(() => Promise.resolve({ ok: false, status: 500 }));
      const service = new GeoService({} as PrismaService, makeConfig());
      await expect(service.geocodeTz('paris')).rejects.toBeInstanceOf(
        BadGatewayException,
      );
    });

    it('resolves tz/lat/lon/displayName/isAirport from the first result', async () => {
      mockFetch(() =>
        Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve([
              {
                lat: '43.6584',
                lon: '7.2159',
                display_name: "Nice Côte d'Azur Airport",
                address: {
                  aeroway: "Nice Côte d'Azur Airport",
                  city: 'Nice',
                  country: 'France',
                  country_code: 'fr',
                },
                class: 'aeroway',
                extratags: { iata: 'NCE' },
              },
            ]),
        }),
      );
      const service = new GeoService({} as PrismaService, makeConfig());
      const result = await service.geocodeTz('nice airport');
      expect(result.tz).toBe('Europe/Paris');
      expect(result.countryCode).toBe('FR');
      expect(result.isAirport).toBe(true);
      expect(result.iata).toBe('NCE');
    });
  });

  describe('Google Places', () => {
    const googleBody = {
      places: [
        {
          id: 'ChIJmaserati',
          displayName: { text: 'Maserati Cannes' },
          formattedAddress: '440 Av. du Campon, 06110 Le Cannet, France',
          location: { latitude: 43.5698, longitude: 7.0123 },
          types: ['car_dealer', 'point_of_interest', 'establishment'],
          addressComponents: [
            {
              longText: 'Le Cannet',
              shortText: 'Le Cannet',
              types: ['locality'],
            },
            { longText: 'France', shortText: 'FR', types: ['country'] },
            { longText: '06110', shortText: '06110', types: ['postal_code'] },
          ],
        },
      ],
    };

    it('searches Google when a key is set and returns short labels plus the full address', async () => {
      const fetchMock = mockFetch(() =>
        Promise.resolve({ ok: true, json: () => Promise.resolve(googleBody) }),
      );
      const service = new GeoService(
        {} as PrismaService,
        makeConfig({ GOOGLE_MAPS_API_KEY: 'test-key' }),
      );
      const { results } = await service.geocodeSearch('Maserati Cannes', 5);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(String(fetchMock.mock.calls[0][0])).toContain(
        'places.googleapis.com',
      );
      expect(results).toHaveLength(1);
      expect(results[0]).toEqual(
        expect.objectContaining({
          displayName: 'Maserati Cannes, Le Cannet, France',
          fullAddress: '440 Av. du Campon, 06110 Le Cannet, France',
          placeId: 'google:ChIJmaserati',
          postalCode: '06110',
          countryCode: 'FR',
          tz: 'Europe/Paris',
        }),
      );
    });

    it('falls back to OpenStreetMap when Google fails', async () => {
      const fetchMock = mockFetch((url) =>
        String(url).includes('googleapis')
          ? Promise.resolve({ ok: false, status: 403 })
          : Promise.resolve({
              ok: true,
              json: () =>
                Promise.resolve([
                  {
                    lat: '43.55',
                    lon: '7.01',
                    display_name: 'Cannes, Alpes-Maritimes, France',
                    osm_type: 'relation',
                    osm_id: 1,
                    address: {
                      city: 'Cannes',
                      country: 'France',
                      country_code: 'fr',
                    },
                  },
                ]),
            }),
      );
      const service = new GeoService(
        {} as PrismaService,
        makeConfig({ GOOGLE_MAPS_API_KEY: 'bad-key' }),
      );
      const { results } = await service.geocodeSearch('Cannes', 5);
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(results[0].placeId).toBe('osm:relation/1');
      expect(results[0].fullAddress).toBe('Cannes, Alpes-Maritimes, France');
    });
  });

  describe('fboLookup', () => {
    it('matches an airport by name or code', () => {
      const service = new GeoService({} as PrismaService, makeConfig());
      expect(service.fboLookup('Nice Airport').name).toBe(
        "Nice Côte d'Azur (NCE)",
      );
      expect(service.fboLookup('NCE').name).toBe("Nice Côte d'Azur (NCE)");
      expect(
        service.fboLookup('Aéroport de Paris-Le Bourget, 93350 Le Bourget')
          .name,
      ).toBe('Paris - Le Bourget (LBG)');
      expect(service.fboLookup('Genève Aéroport').name).toBe('Genève (GVA)');
    });

    it('does not match a keyword buried inside a longer word', () => {
      const service = new GeoService({} as PrismaService, makeConfig());
      // "France" ends in "nce": a raw substring match handed every French
      // address the Nice FBO, so a CDG pickup pre-filled a Nice address.
      expect(
        service.fboLookup(
          'Aéroport de Paris-Charles-de-Gaulle, Tremblay-en-France, France',
        ),
      ).toEqual({ found: false, name: null, fbo: null });
    });

    it('reports not-found for an airport outside the directory', () => {
      const service = new GeoService({} as PrismaService, makeConfig());
      expect(service.fboLookup('Nowhere')).toEqual({
        found: false,
        name: null,
        fbo: null,
      });
    });
  });

  describe('flightCheck', () => {
    it('rejects an invalid flight number format', async () => {
      const service = new GeoService({} as PrismaService, makeConfig());
      await expect(
        service.flightCheck({
          flightNumber: '1234',
          pickupDate: '2026-01-01',
          pickupTime: '10:00',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('degrades gracefully when FlightStats credentials are missing', async () => {
      const service = new GeoService({} as PrismaService, makeConfig());
      const result = await service.flightCheck({
        flightNumber: 'AF1234',
        pickupDate: '2026-01-01',
        pickupTime: '10:00',
      });
      expect(result).toEqual(
        expect.objectContaining({ ok: true, configured: false, match: null }),
      );
    });
  });

  describe('fxRate', () => {
    it('returns 1 for EUR without touching the DB or network', async () => {
      const service = new GeoService({} as PrismaService, makeConfig());
      const result = await service.fxRate('eur');
      expect(result.eurPerUnit).toBe(1);
    });

    it('serves from a same-day cache without calling fetch', async () => {
      const fetchSpy = mockFetch(() => Promise.resolve({}));
      const prisma = {
        fxRateCache: {
          findUnique: jest.fn().mockResolvedValue({
            currency: 'USD',
            eurPerUnit: 0.9,
            fetchedAt: new Date(),
          }),
        },
      } as unknown as PrismaService;
      const service = new GeoService(prisma, makeConfig());
      const result = await service.fxRate('usd');
      expect(result.eurPerUnit).toBe(0.9);
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('fetches and caches when there is no fresh cache entry', async () => {
      mockFetch(() =>
        Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({ result: 'success', rates: { USD: 1.1 } }),
        }),
      );
      const upsert = jest.fn().mockResolvedValue({});
      const prisma = {
        fxRateCache: { findUnique: jest.fn().mockResolvedValue(null), upsert },
      } as unknown as PrismaService;
      const service = new GeoService(prisma, makeConfig());
      const result = await service.fxRate('usd');
      expect(result.eurPerUnit).toBeCloseTo(1 / 1.1);
      expect(upsert).toHaveBeenCalledTimes(1);
    });

    it('404s for a currency the provider does not know', async () => {
      mockFetch(() =>
        Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ result: 'success', rates: {} }),
        }),
      );
      const prisma = {
        fxRateCache: { findUnique: jest.fn().mockResolvedValue(null) },
      } as unknown as PrismaService;
      const service = new GeoService(prisma, makeConfig());
      await expect(service.fxRate('zzz')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('pocSearch', () => {
    it('dedups by name+phone and filters case/accent-insensitively', async () => {
      const prisma = {
        client: {
          findMany: jest.fn().mockResolvedValue([
            { pocName: 'José García', pocPhone: '111' },
            { pocName: 'Jose Garcia', pocPhone: '111' }, // dup of above (same normalized name+phone)
          ]),
        },
        trip: {
          findMany: jest
            .fn()
            .mockResolvedValue([{ pocName: 'Alice', pocPhone: '222' }]),
        },
      } as unknown as PrismaService;
      const service = new GeoService(prisma, makeConfig());
      const { results } = await service.pocSearch('jose', 10);
      expect(results).toEqual([{ name: 'José García', phone: '111' }]);
    });
  });
});

describe('GeoService — an airport typed by its IATA code', () => {
  const originalFetch = global.fetch;
  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  const hit = (over: Record<string, unknown>) => ({
    lat: '48.9695',
    lon: '2.4412',
    display_name: 'x',
    ...over,
  });

  it('puts the airport first, searched by its name, when "LBG" is typed', async () => {
    const fetchMock = mockFetch(() =>
      Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve([
            hit({
              class: 'amenity',
              display_name: 'LBG Coiffure, Le Bourget',
              address: {
                amenity: 'LBG Coiffure',
                city: 'Le Bourget',
                country: 'France',
                country_code: 'fr',
              },
              osm_type: 'node',
              osm_id: 1,
            }),
            hit({
              class: 'aeroway',
              type: 'aerodrome',
              display_name: 'Aéroport de Paris-Le Bourget, Le Bourget, France',
              address: {
                aeroway: 'Aéroport de Paris-Le Bourget',
                city: 'Le Bourget',
                country: 'France',
                country_code: 'fr',
              },
              osm_type: 'way',
              osm_id: 2,
            }),
          ]),
      }),
    );
    const service = new GeoService({} as PrismaService, makeConfig({}));
    const { results } = await service.geocodeSearch('LBG', 5);
    expect(decodeURIComponent(String(fetchMock.mock.calls[0][0]))).toContain(
      'Le Bourget',
    );
    expect(results[0]).toEqual(
      expect.objectContaining({
        isAirport: true,
        iata: 'LBG',
        displayName: expect.stringContaining('Le Bourget') as unknown,
      }),
    );
  });

  it('reads the code in lower case too, and leaves any other text alone', async () => {
    const fetchMock = mockFetch(() =>
      Promise.resolve({ ok: true, json: () => Promise.resolve([]) }),
    );
    const service = new GeoService({} as PrismaService, makeConfig({}));
    await service.geocodeSearch('lbg', 5);
    expect(decodeURIComponent(String(fetchMock.mock.calls[0][0]))).toContain(
      'Le Bourget',
    );
    await service.geocodeSearch('Hotel Negresco', 5);
    expect(decodeURIComponent(String(fetchMock.mock.calls[1][0]))).toContain(
      'q=Hotel Negresco',
    );
  });
});

describe('GeoService — an airport found by its name', () => {
  const originalFetch = global.fetch;
  afterEach(() => {
    global.fetch = originalFetch;
  });

  const lookup = (over: Record<string, unknown>) => {
    mockFetch(() =>
      Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve([
            {
              lat: '43.6602',
              lon: '7.2052',
              display_name: "Nice Côte d'Azur Airport, Nice, France",
              class: 'aeroway',
              type: 'aerodrome',
              address: { country_code: 'fr' },
              ...over,
            },
          ]),
      }),
    );
    return new GeoService({} as PrismaService, makeConfig({}));
  };

  it('gets its IATA code from where it is, when the search gives none', async () => {
    expect((await lookup({}).geocodeTz("Nice Côte d'Azur Airport")).iata).toBe(
      'NCE',
    );
    const { results } = await lookup({}).geocodeSearch('nice airport', 5);
    expect(results[0].iata).toBe('NCE');
  });

  it('gives no code to a hotel next to the airport', async () => {
    const service = lookup({ class: 'tourism', type: 'hotel' });
    expect((await service.geocodeTz('Airport hotel')).iata).toBeNull();
  });
});

describe('GeoService.travelMinutes', () => {
  const originalFetch = global.fetch;
  afterEach(() => {
    global.fetch = originalFetch;
  });
  const later = new Date(Date.now() + 86_400_000);

  it('asks Google Routes for a traffic-aware drive at the pickup time', async () => {
    const fetchMock = jest.fn(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ routes: [{ duration: '1530s' }] }),
      }),
    );
    global.fetch = fetchMock as unknown as typeof fetch;
    const service = new GeoService(
      {} as PrismaService,
      {
        get: (k: string) => (k === 'GOOGLE_MAPS_API_KEY' ? 'key' : undefined),
      } as unknown as ConfigService<EnvironmentVariables, true>,
    );
    await expect(
      service.travelMinutes('Nice Airport', 'Monaco', later),
    ).resolves.toBe(25.5);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toContain('routes.googleapis.com');
    const body = JSON.parse(init.body as string) as Record<string, unknown>;
    expect(body).toMatchObject({
      origin: { address: 'Nice Airport' },
      destination: { address: 'Monaco' },
      routingPreference: 'TRAFFIC_AWARE',
      departureTime: later.toISOString(),
    });
  });

  it('gives nothing without a key, and nothing when Google fails', async () => {
    const noKey = new GeoService(
      {} as PrismaService,
      { get: () => undefined } as unknown as ConfigService<
        EnvironmentVariables,
        true
      >,
    );
    await expect(noKey.travelMinutes('A', 'B', later)).resolves.toBeNull();

    global.fetch = jest.fn(() =>
      Promise.resolve({ ok: false, status: 403 }),
    ) as unknown as typeof fetch;
    const withKey = new GeoService(
      {} as PrismaService,
      {
        get: (k: string) => (k === 'GOOGLE_MAPS_API_KEY' ? 'key' : undefined),
      } as unknown as ConfigService<EnvironmentVariables, true>,
    );
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    await expect(withKey.travelMinutes('A', 'B', later)).resolves.toBeNull();
  });
  // Awaited by the booking save: a Google that never answers must not hold it.
  it('gives up after a few seconds when Google does not answer', async () => {
    global.fetch = jest.fn(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () =>
            reject(init.signal?.reason as Error),
          );
        }),
    ) as unknown as typeof fetch;
    const service = new GeoService(
      {} as PrismaService,
      {
        get: (k: string) => (k === 'GOOGLE_MAPS_API_KEY' ? 'key' : undefined),
      } as unknown as ConfigService<EnvironmentVariables, true>,
    );
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const started = Date.now();
    await expect(service.travelMinutes('A', 'B', later)).resolves.toBeNull();
    expect(Date.now() - started).toBeLessThan(6_000);
  }, 10_000);
});
