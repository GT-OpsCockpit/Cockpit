import { Inject, Injectable } from '@nestjs/common';
import { WHATSAPP_PROVIDER } from './whatsapp-provider.interface';
import type { WhatsAppProvider } from './whatsapp-provider.interface';

@Injectable()
export class NotificationsService {
  constructor(
    /** null when WhatsApp is switched off (WHATSAPP_ENABLED). */
    @Inject(WHATSAPP_PROVIDER)
    private readonly provider: WhatsAppProvider | null,
  ) {}

  /** Callers check this first: with WhatsApp off they carry on without sending. */
  get enabled(): boolean {
    return this.provider !== null;
  }

  send(phone: string, body: string, mediaUrl?: string): Promise<void> {
    if (!this.provider) throw new Error('WhatsApp is switched off.');
    return this.provider.send(phone, body, mediaUrl);
  }
}
