import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateVipProviderDto } from './create-vip-provider.dto';

function base(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    name: 'Paris VIP Services',
    email: 'contact@parisvip.fr',
    phone: '+33612345678',
    countryCode: 'FR',
    airports: ['CDG'],
    baseRate: 250,
    paxIncluded: 2,
    luggageIncluded: 3,
    extraPaxRate: 50,
    extraLuggageRate: 20,
    markUpPercent: 15,
    ...overrides,
  };
}

async function errorsOf(plain: Record<string, unknown>): Promise<string[]> {
  const errors = await validate(plainToInstance(CreateVipProviderDto, plain));
  return errors.map((e) => e.property);
}

describe('CreateVipProviderDto', () => {
  it('accepts a complete provider', async () => {
    expect(await errorsOf(base())).toEqual([]);
  });

  it('refuses a provider with any field missing', async () => {
    for (const field of Object.keys(base())) {
      const plain = base();
      delete plain[field];
      expect(await errorsOf(plain)).toContain(field);
    }
  });

  it('needs at least one airport, each a 3-letter code', async () => {
    expect(await errorsOf(base({ airports: [] }))).toContain('airports');
    expect(await errorsOf(base({ airports: ['PARIS'] }))).toContain('airports');
    expect(await errorsOf(base({ airports: ['CDG', ''] }))).toContain('airports');
  });

  it('reads the airports upper-case, trimmed and without duplicates', () => {
    const dto = plainToInstance(CreateVipProviderDto, base({ airports: [' cdg ', 'ory', 'CDG'] }));
    expect(dto.airports).toEqual(['CDG', 'ORY']);
  });

  it('only accepts a mark-up from 5 to 50 in steps of 5', async () => {
    expect(await errorsOf(base({ markUpPercent: 5 }))).toEqual([]);
    expect(await errorsOf(base({ markUpPercent: 50 }))).toEqual([]);
    expect(await errorsOf(base({ markUpPercent: 12 }))).toContain('markUpPercent');
    expect(await errorsOf(base({ markUpPercent: 55 }))).toContain('markUpPercent');
  });

  it('refuses negative rates and a non-whole number of passengers or luggage', async () => {
    expect(await errorsOf(base({ baseRate: -1 }))).toContain('baseRate');
    expect(await errorsOf(base({ paxIncluded: 1.5 }))).toContain('paxIncluded');
    expect(await errorsOf(base({ luggageIncluded: -1 }))).toContain('luggageIncluded');
  });

  it('needs a valid email, phone and country', async () => {
    expect(await errorsOf(base({ email: 'nope' }))).toContain('email');
    expect(await errorsOf(base({ phone: '' }))).toContain('phone');
    expect(await errorsOf(base({ countryCode: '' }))).toContain('countryCode');
  });
});
