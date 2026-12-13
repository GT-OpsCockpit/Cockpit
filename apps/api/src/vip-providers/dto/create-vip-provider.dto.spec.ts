import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateVipProviderDto } from './create-vip-provider.dto';

function rate(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    airportIata: 'CDG',
    baseRate: 250,
    paxIncluded: 2,
    luggageIncluded: 3,
    extraPaxRate: 50,
    extraLuggageRate: 20,
    markUpPercent: 15,
    sameForDepartures: true,
    ...overrides,
  };
}

function base(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    name: 'Paris VIP Services',
    countryCode: 'FR',
    email: 'contact@parisvip.fr',
    phone: '+33612345678',
    pricesIncludeVat: false,
    rates: [rate()],
    ...overrides,
  };
}

async function isValid(plain: Record<string, unknown>): Promise<boolean> {
  return (
    (await validate(plainToInstance(CreateVipProviderDto, plain))).length === 0
  );
}

describe('CreateVipProviderDto', () => {
  it('accepts a complete provider', async () => {
    expect(await isValid(base())).toBe(true);
  });

  it('refuses a provider with any field missing', async () => {
    for (const field of Object.keys(base())) {
      const plain = base();
      delete plain[field];
      expect(await isValid(plain)).toBe(false);
    }
  });

  it('refuses an airport with any rate missing', async () => {
    for (const field of Object.keys(rate())) {
      const incomplete = rate();
      delete incomplete[field];
      expect(await isValid(base({ rates: [incomplete] }))).toBe(false);
    }
  });

  it('needs at least one airport, each a 3-letter code', async () => {
    expect(await isValid(base({ rates: [] }))).toBe(false);
    expect(
      await isValid(base({ rates: [rate({ airportIata: 'PARIS' })] })),
    ).toBe(false);
    expect(await isValid(base({ rates: [rate({ airportIata: '' })] }))).toBe(
      false,
    );
  });

  it('accepts several airports, each with its own rates', async () => {
    expect(
      await isValid(
        base({
          rates: [
            rate(),
            rate({ airportIata: 'ORY', baseRate: 180, markUpPercent: 20 }),
          ],
        }),
      ),
    ).toBe(true);
  });

  it('reads the airport code upper-case and trimmed', () => {
    const dto = plainToInstance(
      CreateVipProviderDto,
      base({ rates: [rate({ airportIata: ' cdg ' })] }),
    );
    expect(dto.rates[0].airportIata).toBe('CDG');
  });

  it('only accepts a mark-up from 5 to 50 in steps of 5', async () => {
    expect(await isValid(base({ rates: [rate({ markUpPercent: 5 })] }))).toBe(
      true,
    );
    expect(await isValid(base({ rates: [rate({ markUpPercent: 50 })] }))).toBe(
      true,
    );
    expect(await isValid(base({ rates: [rate({ markUpPercent: 12 })] }))).toBe(
      false,
    );
    expect(await isValid(base({ rates: [rate({ markUpPercent: 55 })] }))).toBe(
      false,
    );
  });

  it('refuses negative rates and a non-whole number of passengers or luggage', async () => {
    expect(await isValid(base({ rates: [rate({ baseRate: -1 })] }))).toBe(
      false,
    );
    expect(await isValid(base({ rates: [rate({ paxIncluded: 1.5 })] }))).toBe(
      false,
    );
    expect(
      await isValid(base({ rates: [rate({ luggageIncluded: -1 })] })),
    ).toBe(false);
  });

  it('needs the departures grid only when they are not the same as the arrivals', async () => {
    const own = {
      sameForDepartures: false,
      departureBaseRate: 300,
      departurePaxIncluded: 2,
      departureLuggageIncluded: 3,
      departureExtraPaxRate: 60,
      departureExtraLuggageRate: 25,
      departureMarkUpPercent: 20,
    };
    expect(await isValid(base({ rates: [rate(own)] }))).toBe(true);
    for (const field of Object.keys(own).filter(
      (f) => f !== 'sameForDepartures',
    )) {
      const incomplete: Record<string, unknown> = { ...own };
      delete incomplete[field];
      expect(await isValid(base({ rates: [rate(incomplete)] }))).toBe(false);
    }
    expect(
      await isValid(
        base({ rates: [rate({ ...own, departureMarkUpPercent: 12 })] }),
      ),
    ).toBe(false);
  });

  it('needs to be told whether the arrivals and the prices include VAT', async () => {
    expect(
      await isValid(base({ rates: [rate({ sameForDepartures: undefined })] })),
    ).toBe(false);
    expect(await isValid(base({ pricesIncludeVat: undefined }))).toBe(false);
    expect(await isValid(base({ pricesIncludeVat: true }))).toBe(true);
  });

  it('needs a valid email, phone and country', async () => {
    expect(await isValid(base({ email: 'nope' }))).toBe(false);
    expect(await isValid(base({ phone: '' }))).toBe(false);
    expect(await isValid(base({ countryCode: '' }))).toBe(false);
  });
});
