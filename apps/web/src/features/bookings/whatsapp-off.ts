import { useMetaControllerGetMeta } from '@cockpit/shared/api'

/** Said wherever the server would have sent a WhatsApp while it is switched off (API's WHATSAPP_ENABLED). */
export const WHATSAPP_OFF = 'WhatsApp is off for now'

/** False while the server's WhatsApp is switched off; true until /meta says otherwise. */
export function useWhatsappEnabled(): boolean {
  return useMetaControllerGetMeta().data?.whatsappEnabled !== false
}
