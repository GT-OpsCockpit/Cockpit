import { toast } from 'sonner'
import { useMetaControllerGetMeta } from '@cockpit/shared/api'

/** Said wherever a WhatsApp would have gone out while it is switched off (API's WHATSAPP_ENABLED). */
export const WHATSAPP_OFF = 'WhatsApp is off for now'

/** False while WhatsApp is switched off; true until /meta says otherwise. */
export function useWhatsappEnabled(): boolean {
  return useMetaControllerGetMeta().data?.whatsappEnabled !== false
}

/** The driver's own page, the link the dispatch WhatsApp carries. */
export function driverLink(ref: string): string {
  return `${window.location.origin}/driver/${ref}`
}

/**
 * After "Send to the driver". With WhatsApp off nothing reached the driver:
 * the trip is only marked as sent, and the dispatcher copies the link to give it.
 */
export function toastDispatched(ref: string, whatsappEnabled: boolean, sent: string, marked: string) {
  if (whatsappEnabled) {
    toast.success(sent)
    return
  }
  toast.success(marked, {
    description: `${WHATSAPP_OFF}: send the driver their link yourself.`,
    action: { label: 'Copy link', onClick: () => void navigator.clipboard.writeText(driverLink(ref)) },
    duration: 15_000,
  })
}
