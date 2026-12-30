import { useState } from 'react'
import { sameExtras } from '@cockpit/shared'
import type { TripEntity, UpdateTripResponseEntity } from '@cockpit/shared/api'
import { getTripsControllerListQueryKey, useTripsControllerUpdate } from '@cockpit/shared/api'
import { Copy } from 'lucide-react'
import { toast } from 'sonner'
import { queryClient } from '@/lib/query-client'
import { getApiErrorMessage } from '@/lib/api-error'
import { useRecordForm } from '@/lib/use-record-form'
import { RecordFormDialog } from '@/components/record-form-dialog'
import { usePermission } from '@/features/auth/use-permission'
import { PermissionWarning } from '@/components/permission-warning'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { TripFormFields } from './trip-form-fields'
import { isTripCompleted } from './trip-status'
import { tripFormDefaults, tripFormSchema, type TripFormValues } from './trip-form-schema'
import { toUpdateTripDto, tripToFormValues } from './trip-form-mapping'
import { validatedExtras } from './trip-extras'
import { DuplicateReturnDialog, useCreateCopies } from './booking-duplicate-dialog'
import { VipCancellationDialog, type VipCancellationTarget } from './vip-cancellation-dialog'
import { VipEmailDialog } from './vip-email-dialog'
import { CancelNoticeDialog, lostJob, type CancelNoticeTarget } from './cancel-notice-dialog'
import { SendBookingDialog, type SendBookingTarget } from './send-booking-dialog'

/** What the save needs to know about the booking as it was *before* it — see submit(). */
interface SavedEdit {
  response: UpdateTripResponseEntity
  outgoingDriverRef?: string
  outgoingPartnerRef?: string
  outgoingDirectPartnerRef?: string
  wasFarmedOut: boolean
  outgoingVipProviderId: string | null
}

/** A validated event takes no more bookings: the copy of one of its bookings is an ordinary one. */
const copySourceOf = (trip: TripEntity): TripFormValues => ({
  ...tripToFormValues(trip),
  ...(trip.event?.validatedAt && { eventRef: '', sticker: '' }),
})

export function BookingEditDialog({
  trip,
  onOpenChange,
}: {
  trip: TripEntity | null
  onOpenChange: (open: boolean) => void
}) {
  const updateTrip = useTripsControllerUpdate()
  // Both outlive the edit dialog closing (RecordFormDialog's `open` toggles off
  // right after a successful save).
  const [emailTarget, setEmailTarget] = useState<SendBookingTarget | null>(null)
  const [cancelNotice, setCancelNotice] = useState<CancelNoticeTarget | null>(null)
  const [vipCancellation, setVipCancellation] = useState<VipCancellationTarget | null>(null)
  // The request to the VIP Meet & Greet company this save booked.
  const [vipRequestRef, setVipRequestRef] = useState<string | null>(null)
  // Mirrors the legacy's openEditTripModal: whether to notify the driver via WhatsApp
  // after saving is never a user choice here — it's "yes" iff the trip already had a
  // driver assigned before this edit (hence the "Confirm and send" vs "Confirm" label).
  const hadDriver = !!trip?.driver

  // UX-layer mirror of the server-side gate in TripsService.update() (see
  // docs/agents/permissions.md) — disables controls the API would reject
  // anyway, before the user tries. The API enforces this independently
  // regardless of what's disabled here.
  const canEditPast = usePermission('trip:edit-past')
  const canEditPrice = usePermission('trip:edit-price')
  const isPast = !!trip && new Date(trip.pickupAt) < new Date()
  const pastLockout = isPast && !canEditPast
  const priceLockout = !canEditPrice
  // Changing a price on a finished or invoiced trip also asks for the admin's password (the API checks it).
  const [adminPassword, setAdminPassword] = useState('')

  const record = useRecordForm<TripFormValues, SavedEdit>({
    schema: tripFormSchema,
    values: trip ? tripToFormValues(trip) : tripFormDefaults(),
    submit: async (values) => {
      // Captured BEFORE the save, because the cancellation notice goes to the
      // partner the booking is being taken away from — by the time the PUT
      // returns, partnerRef no longer names them (common.js:2686).
      const outgoingDriverRef = trip!.driver?.ref
      const outgoingPartnerRef = trip!.partner?.ref
      const outgoingDirectPartnerRef = trip!.directPartner?.ref
      const wasFarmedOut = trip!.subContractor
      const outgoingVipProviderId = trip!.vipProviderId
      const response = await updateTrip.mutateAsync({
        ref: trip!.ref,
        data: toUpdateTripDto(values, { notifyDriver: hadDriver, adminPassword }),
      })
      return { response, outgoingDriverRef, outgoingPartnerRef, outgoingDirectPartnerRef, wasFarmedOut, outgoingVipProviderId }
    },
    success: () => `Trip ${trip?.ref} updated.`,
    error: 'Error updating booking.',
    invalidate: [getTripsControllerListQueryKey()],
    close: () => {
      setAdminPassword('')
      onOpenChange(false)
    },
    onSuccess: async ({ response, outgoingDriverRef, outgoingPartnerRef, outgoingDirectPartnerRef, wasFarmedOut, outgoingVipProviderId }, values) => {
      if (response.notifyWarning) toast.warning(response.notifyWarning)
      // The Meet & Greet was taken off the company that had been asked for it.
      if (response.vipCancellation) setVipCancellation({ ref: response.trip.ref, draft: response.vipCancellation })
      // …and a company newly booked is asked for it, as on a new booking.
      const { vipProviderId, assignmentCancelled } = response.trip
      if (vipProviderId && vipProviderId !== outgoingVipProviderId && !assignmentCancelled) setVipRequestRef(response.trip.ref)
      // Farmed out here: recap the mission to the partner. Taken back off
      // them: tell them it's cancelled. Both open a review-then-send dialog —
      // nothing is sent until the dispatcher clicks Send in it.
      // …or handed to a different partner company: the new one is told too.
      const directPartnerChanged =
        !!values.directPartnerRef && values.directPartnerRef !== outgoingDirectPartnerRef
      const partnerDriverChanged =
        !values.subContractorNoDriver && !!values.partnerRef && values.partnerRef !== outgoingPartnerRef
      // The server has already emailed whoever lost the job: only their WhatsApp is left to offer.
      setCancelNotice(lostJob(trip!.ref, response.cancelNotice))
      const partnerLost =
        (!!outgoingPartnerRef && (!values.subContractor || values.subContractorNoDriver || partnerDriverChanged)) ||
        (!!outgoingDirectPartnerRef && (!values.subContractor || !values.subContractorNoDriver || directPartnerChanged))
      if (partnerLost && !response.notifyWarning && !response.cancelNotice) toast.info('The previous partner was notified of the cancellation by email.')
      if (values.subContractor && (!wasFarmedOut || directPartnerChanged || partnerDriverChanged)) {
        setEmailTarget({ ref: response.trip.ref, to: 'partner', kind: 'assigned' })
      } else if (response.subcontractUpdateRequired) {
        // Same partner, but the job they were sent has changed: the status went
        // back to Sent and they get the updated recap, with fresh Confirm/Decline
        // buttons (the old email's links no longer work).
        setEmailTarget({ ref: response.trip.ref, to: 'partner', kind: 'updated' })
      } else if (response.driverSendRequired) {
        const sameDriver = response.trip.driver?.ref === outgoingDriverRef
        setEmailTarget({ ref: response.trip.ref, to: 'driver', kind: sameDriver ? 'updated' : 'assigned' })
      }
    },
    disabled: !trip || pastLockout,
  })

  // Duplicate / Return copies the booking as saved, not the unsaved edits in the form.
  const { createCopies, pending: copying } = useCreateCopies()
  const [copySource, setCopySource] = useState<TripFormValues | null>(null)

  const priceEur = record.form.watch('priceEur')
  const partnerRateEur = record.form.watch('partnerRateEur')
  const noVat = record.form.watch('noVat')
  const priceExVat = record.form.watch('priceExVat')
  const extras = record.form.watch('extras')
  const priceChanged =
    !!trip &&
    isTripCompleted(trip) &&
    (Number(priceEur ?? 0) !== Number(trip.priceEur ?? 0) ||
      Number(partnerRateEur ?? 0) !== Number(trip.partnerRateEur ?? 0) ||
      !!noVat !== !!trip.noVat ||
      (priceExVat ?? true) !== trip.priceExVat ||
      !sameExtras(validatedExtras(extras), trip.extras))

  return (
    <>
      <RecordFormDialog
        open={!!trip}
        onOpenChange={onOpenChange}
        title={`Edit booking${trip ? ` — ${trip.ref}` : ''}`}
        record={record}
        submitLabel={hadDriver ? 'Confirm and send' : 'Confirm'}
        submitDisabled={pastLockout || (priceChanged && !adminPassword)}
        actions={
          <Button type="button" variant="outline" disabled={!trip || copying} onClick={() => trip && setCopySource(copySourceOf(trip))}>
            <Copy />
            Duplicate / Return
          </Button>
        }
        contentClassName="sm:max-w-7xl"
        layout="scroll-body"
      >
        <div className="grid gap-4">
          {pastLockout && (
            <PermissionWarning>
              This booking's pickup is already in the past — only an Admin can edit it.
            </PermissionWarning>
          )}
          <TripFormFields
            form={record.form}
            trip={trip}
            disabled={pastLockout}
            priceDisabled={priceLockout}
            priceDisabledReason={
              priceLockout && !pastLockout
                ? 'Changing the Retail net / Partner rate net requires the Admin role.'
                : undefined
            }
          />
          {priceChanged && (
            <div className="grid max-w-xs gap-1.5">
              <Label htmlFor="trip-admin-password">Admin code (your login password) — required to change the price of a finished trip</Label>
              <Input
                id="trip-admin-password"
                type="password"
                autoComplete="current-password"
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
              />
            </div>
          )}
        </div>
      </RecordFormDialog>
      <DuplicateReturnDialog
        source={copySource}
        pending={copying}
        onOpenChange={(open) => !open && setCopySource(null)}
        onConfirm={async (options) => {
          try {
            const refs = await createCopies(copySource!, options)
            toast.success(`${refs.length} ${options.kind === 'return' ? 'return' : 'duplicate'} booking${refs.length === 1 ? '' : 's'} created: ${refs.join(', ')}.`)
            setCopySource(null)
            void queryClient.invalidateQueries({ queryKey: getTripsControllerListQueryKey() })
          } catch (error) {
            toast.error(getApiErrorMessage(error, 'Error during creation.'))
          }
        }}
      />
      {/* One window at a time: the former VIP company, the new one, who lost the job, then who has it. */}
      <VipCancellationDialog target={vipCancellation} onClose={() => setVipCancellation(null)} />
      <VipEmailDialog tripRef={vipCancellation ? null : vipRequestRef} onOpenChange={(open) => !open && setVipRequestRef(null)} />
      <CancelNoticeDialog target={vipCancellation || vipRequestRef ? null : cancelNotice} onClose={() => setCancelNotice(null)} />
      <SendBookingDialog
        target={vipCancellation || vipRequestRef || cancelNotice ? null : emailTarget}
        onOpenChange={(open) => !open && setEmailTarget(null)}
      />
    </>
  )
}
