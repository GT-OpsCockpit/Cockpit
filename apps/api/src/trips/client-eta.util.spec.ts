import { clientEta, resolveClientTimezone } from './client-eta.util';

// 14:40 UTC = 15:40 in Nice (winter), 09:40 in New York.
const END = new Date('2026-12-18T14:40:00Z');
const transfer = {
  estimatedEndAt: END,
  timezone: 'Europe/Paris',
  service: 'TSF',
};

describe('clientEta', () => {
  it('gives the ETA in local time, then the client’s own time and city', () => {
    expect(clientEta(transfer, 'America/New_York')).toEqual({
      label: 'ETA at destination',
      value: '15:40 local time (09:40 New York time)',
    });
  });

  it('shows a single time when the client’s clock is the same', () => {
    expect(clientEta(transfer, 'Europe/Paris')?.value).toBe('15:40 local time');
    expect(clientEta(transfer, 'Europe/Brussels')?.value).toBe(
      '15:40 local time',
    );
  });

  it('shows a single time when the client’s time zone is unknown', () => {
    expect(clientEta(transfer, null)?.value).toBe('15:40 local time');
  });

  it('dates the client’s time when it falls on another day', () => {
    expect(
      clientEta(
        { ...transfer, estimatedEndAt: new Date('2026-12-18T17:40:00Z') },
        'Asia/Tokyo',
      )?.value,
    ).toBe('18:40 local time (02:40 19/12 Tokyo time)');
  });

  it('calls a disposal’s estimate the end of service', () => {
    expect(clientEta({ ...transfer, service: 'ASD' }, 'Europe/London')).toEqual(
      {
        label: 'End of service (est.)',
        value: '15:40 local time (14:40 London time)',
      },
    );
  });

  it('is null without an estimate', () => {
    expect(
      clientEta({ ...transfer, estimatedEndAt: null }, 'America/New_York'),
    ).toBeNull();
  });
});

describe('resolveClientTimezone', () => {
  const lookups = (city: string | null, country: string | null) => ({
    cityZone: jest.fn(() => Promise.resolve(city)),
    countryZone: jest.fn(() => Promise.resolve(country)),
  });

  it('finds the city’s zone when the account has a city', async () => {
    const deps = lookups('America/Los_Angeles', 'America/New_York');
    await expect(
      resolveClientTimezone({ city: ' Los Angeles ', countryCode: 'US' }, deps),
    ).resolves.toBe('America/Los_Angeles');
    expect(deps.cityZone).toHaveBeenCalledWith('Los Angeles', 'US');
  });

  it('falls back on the country’s zone without a city, or when it is not found', async () => {
    const noCity = lookups('America/Los_Angeles', 'Europe/London');
    await expect(
      resolveClientTimezone({ city: null, countryCode: 'GB' }, noCity),
    ).resolves.toBe('Europe/London');
    expect(noCity.cityZone).not.toHaveBeenCalled();

    const notFound = lookups(null, 'America/New_York');
    await expect(
      resolveClientTimezone({ city: 'Nowhere', countryCode: 'US' }, notFound),
    ).resolves.toBe('America/New_York');
  });

  it('is null without a country', async () => {
    const deps = lookups('Europe/Paris', 'Europe/Paris');
    await expect(
      resolveClientTimezone({ city: 'Paris', countryCode: null }, deps),
    ).resolves.toBeNull();
    expect(deps.cityZone).not.toHaveBeenCalled();
  });
});
