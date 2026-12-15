import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NotificationsService } from './notifications.service';
import { TwilioWhatsAppProvider } from './twilio-whatsapp.provider';
import { DevLogWhatsAppProvider } from './dev-log-whatsapp.provider';
import {
  WHATSAPP_PROVIDER,
  WhatsAppProvider,
} from './whatsapp-provider.interface';
import { EnvironmentVariables } from '../config/env.validation';

/** Which provider sends WhatsApp messages; null when they are switched off. */
export function whatsappProviderFactory(
  config: ConfigService<EnvironmentVariables, true>,
  twilio: TwilioWhatsAppProvider,
  devLog: DevLogWhatsAppProvider,
): WhatsAppProvider | null {
  // Switched off: no provider at all, so nothing can be sent by mistake.
  if (config.get('WHATSAPP_ENABLED', { infer: true }) !== 'true') return null;
  const configured =
    !!config.get('TWILIO_ACCOUNT_SID', { infer: true }) &&
    !!config.get('TWILIO_AUTH_TOKEN', { infer: true });
  const isProduction = config.get('NODE_ENV', { infer: true }) === 'production';
  // Never fall back to the dev-log provider in production: a missing
  // Twilio credential there must keep failing loudly (TwilioWhatsAppProvider
  // already throws on send), same guarantee as AUTH_DEV_OTP.
  return configured || isProduction ? twilio : devLog;
}

@Module({
  providers: [
    NotificationsService,
    TwilioWhatsAppProvider,
    DevLogWhatsAppProvider,
    {
      provide: WHATSAPP_PROVIDER,
      inject: [ConfigService, TwilioWhatsAppProvider, DevLogWhatsAppProvider],
      useFactory: whatsappProviderFactory,
    },
  ],
  exports: [NotificationsService],
})
export class NotificationsModule {}
