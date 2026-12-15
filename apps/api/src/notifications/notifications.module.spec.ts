import { ConfigService } from '@nestjs/config';
import { whatsappProviderFactory } from './notifications.module';
import { TwilioWhatsAppProvider } from './twilio-whatsapp.provider';
import { DevLogWhatsAppProvider } from './dev-log-whatsapp.provider';
import { EnvironmentVariables } from '../config/env.validation';

describe('whatsappProviderFactory', () => {
  const twilio = {} as TwilioWhatsAppProvider;
  const devLog = {} as DevLogWhatsAppProvider;
  const pick = (env: Partial<Record<keyof EnvironmentVariables, string>>) =>
    whatsappProviderFactory(
      { get: (key: keyof EnvironmentVariables) => env[key] } as ConfigService<
        EnvironmentVariables,
        true
      >,
      twilio,
      devLog,
    );

  it('switched off (the default): no provider, even with Twilio set up', () => {
    expect(
      pick({
        WHATSAPP_ENABLED: 'false',
        TWILIO_ACCOUNT_SID: 'AC1',
        TWILIO_AUTH_TOKEN: 't',
      }),
    ).toBeNull();
    expect(pick({})).toBeNull();
  });

  it('switched on: Twilio when set up or in production, the dev log otherwise', () => {
    expect(
      pick({
        WHATSAPP_ENABLED: 'true',
        TWILIO_ACCOUNT_SID: 'AC1',
        TWILIO_AUTH_TOKEN: 't',
      }),
    ).toBe(twilio);
    expect(pick({ WHATSAPP_ENABLED: 'true', NODE_ENV: 'production' })).toBe(
      twilio,
    );
    expect(pick({ WHATSAPP_ENABLED: 'true', NODE_ENV: 'development' })).toBe(
      devLog,
    );
  });
});
