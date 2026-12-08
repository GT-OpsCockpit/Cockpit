import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateVipProviderDto } from './create-vip-provider.dto';

function base(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    name: 'Paris VIP Services',
    airportIata: 'CDG',
    email: 'contact@parisvip.fr',
    ...overrides,
  };
}

async function errorsOf(plain: Record<string, unknown>): Promise<string[]> {
  const errors = await validate(plainToInstance(CreateVipProviderDto, plain));
  return errors.map((e) => e.property);
}

describe('CreateVipProviderDto', () => {
  it('accepts a provider with just a name, an airport and an email', async () => {
    expect(await errorsOf(base())).toEqual([]);
  });

  it('reads the airport code in lower case, with spaces, as the upper-case code', () => {
    const dto = plainToInstance(CreateVipProviderDto, base({ airportIata: ' cdg ' }));
    expect(dto.airportIata).toBe('CDG');
  });

  it('rejects anything but a 3-letter airport code', async () => {
    expect(await errorsOf(base({ airportIata: 'PARIS' }))).toContain('airportIata');
    expect(await errorsOf(base({ airportIata: 'C1G' }))).toContain('airportIata');
  });

  it('needs a name and a valid email', async () => {
    expect(await errorsOf(base({ name: '' }))).toContain('name');
    expect(await errorsOf(base({ email: 'nope' }))).toContain('email');
  });

  it('accepts a blank phone and country (the edit form clears them that way), rejects a bad phone', async () => {
    expect(await errorsOf(base({ phone: '', countryCode: '' }))).toEqual([]);
    expect(await errorsOf(base({ phone: '0612345678' }))).toContain('phone');
    expect(await errorsOf(base({ phone: '+33612345678', countryCode: 'FR' }))).toEqual([]);
  });
});
