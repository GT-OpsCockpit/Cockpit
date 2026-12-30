import { whatsappUrl } from '@cockpit/shared'

/**
 * Opens the dispatcher's own WhatsApp app on that number, message written. The
 * page stays where it is; whether the message then left is not known.
 */
export function openWhatsapp(phone: string, text: string) {
  window.location.assign(whatsappUrl(phone, text))
}
