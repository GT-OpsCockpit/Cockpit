import { toast } from 'sonner'
import type { TripEntity } from '@cockpit/shared/api'
import { getTripsControllerListQueryKey, useTripsControllerDispatchDriver } from '@cockpit/shared/api'
import { queryClient } from '@/lib/query-client'
import { getApiErrorMessage } from '@/lib/api-error'
import { ConfirmActionDialog } from '@/components/confirm-action-dialog'
import { toastDispatched, useWhatsappEnabled, WHATSAPP_OFF } from './whatsapp-off'

export function DispatchConfirmDialog({
  trip,
  onOpenChange,
}: {
  trip: TripEntity | null
  onOpenChange: (open: boolean) => void
}) {
  const dispatchDriver = useTripsControllerDispatchDriver()
  const whatsappEnabled = useWhatsappEnabled()

  const confirm = async () => {
    if (!trip) return
    try {
      await dispatchDriver.mutateAsync({ ref: trip.ref })
      toastDispatched(
        trip.ref,
        whatsappEnabled,
        `Trip ${trip.ref} dispatched to the driver.`,
        `Trip ${trip.ref} marked as sent to the driver.`,
      )
      void queryClient.invalidateQueries({ queryKey: getTripsControllerListQueryKey() })
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Error sending to the driver.'))
    } finally {
      onOpenChange(false)
    }
  }

  return (
    <ConfirmActionDialog
      open={!!trip}
      onOpenChange={onOpenChange}
      title="Dispatch to the driver?"
      description={
        trip &&
        (whatsappEnabled
          ? `Trip ${trip.ref} will be sent to the assigned driver via WhatsApp.`
          : `${WHATSAPP_OFF}: trip ${trip.ref} will be marked as sent, and you send the driver their link yourself.`)
      }
      cancelLabel="No"
      confirmLabel="Yes"
      pending={dispatchDriver.isPending}
      onConfirm={confirm}
    />
  )
}
