import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { toast } from 'sonner'
import { getTripsControllerListQueryKey, useMetaControllerGetMeta, useTripsControllerCreate } from '@cockpit/shared/api'
import { queryClient } from '@/lib/query-client'
import { getApiErrorMessage } from '@/lib/api-error'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { RecordFormDialog } from '@/components/record-form-dialog'
import { TripFormFields } from '../bookings/trip-form-fields'
import { tripFormDefaults, tripFormSchema, type TripFormValues } from '../bookings/trip-form-schema'
import { forEventPlace } from './event-prefill'
import type { ConfirmedEvent } from './event-select-panel'
import { buildEventTripDto } from './bulk-create'
import { BulkDatesDialog } from './bulk-dates-dialog'

// Deliberately separate from Bookings' "newBookingDraft" key — an event-locked
// client ref should never leak onto the plain Bookings creation dialog later.
const DRAFT_KEY = 'newEventBookingDraft'

function loadDraft(): TripFormValues {
  try {
    const raw = localStorage.getItem(DRAFT_KEY)
    if (!raw) return tripFormDefaults()
    return { ...tripFormDefaults(), ...JSON.parse(raw) }
  } catch {
    return tripFormDefaults()
  }
}

function saveDraft(values: TripFormValues) {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(values))
  } catch {
    // storage unavailable — nothing to do
  }
}

function clearDraft() {
  try {
    localStorage.removeItem(DRAFT_KEY)
  } catch {
    // ignore
  }
}

/**
 * "New booking" modal for the Events page (events.html:63-228, minus the
 * dispatcher-specific bits): same TripFormFields as Bookings, but the
 * Customer field locks to the confirmed event once one is picked above, and
 * "Create & Dispatch" is replaced by "Create bulk" (dispatching one driver
 * at a time doesn't apply to a batch).
 */
export function EventBookingDialog({
  open,
  onOpenChange,
  confirmed,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  confirmed: ConfirmedEvent | null
}) {
  const form = useForm<TripFormValues>({
    resolver: zodResolver(tripFormSchema),
    defaultValues: loadDraft(),
  })
  const [bulkOpen, setBulkOpen] = useState(false)

  const meta = useMetaControllerGetMeta()
  const forEvent = (values: TripFormValues) => forEventPlace(values, confirmed, meta.data)

  useEffect(() => {
    if (!open) return
    const draft = loadDraft()
    // The same event's draft stays as it was left.
    form.reset(confirmed && draft.eventRef === confirmed.event.ref ? draft : forEvent(draft))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  useEffect(() => {
    const subscription = form.watch((values) => saveDraft(values as TripFormValues))
    return () => subscription.unsubscribe()
  }, [form])

  useEffect(() => {
    form.reset(forEvent(form.getValues()))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [confirmed, form])

  const createTrip = useTripsControllerCreate()

  const afterCreate = () => {
    form.reset(forEvent(tripFormDefaults()))
    clearDraft()
    onOpenChange(false)
    void queryClient.invalidateQueries({ queryKey: getTripsControllerListQueryKey() })
  }

  const onCreate = form.handleSubmit(async (values) => {
    try {
      const trip = await createTrip.mutateAsync({ data: buildEventTripDto(values) })
      toast.success(`Trip ${trip.ref} created (account ${trip.client.ref}).`)
      if (trip.notifyWarning) toast.warning(trip.notifyWarning)
      afterCreate()
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Error during creation.'))
    }
  })

  const onCreateBulk = async () => {
    const valid = await form.trigger()
    if (!valid) return
    setBulkOpen(true)
  }

  return (
    <>
      <RecordFormDialog
        open={open}
        onOpenChange={onOpenChange}
        title={`New booking${confirmed ? ` — ${confirmed.event.name}` : ''}`}
        record={{ form, onSubmit: onCreate, isSubmitting: createTrip.isPending }}
        submitLabel="Create"
        contentClassName="sm:max-w-4xl"
        layout="scroll-body"
        actions={
          <Button
            type="button"
            variant="secondary"
            disabled={createTrip.isPending || !confirmed}
            title={confirmed ? undefined : 'Select an event above first'}
            onClick={onCreateBulk}
          >
            {createTrip.isPending && <Spinner />}
            Create bulk
          </Button>
        }
      >
        <TripFormFields
          form={form}
          clientFieldDisabled={!!confirmed}
          hideVatMode
          clientSeedOption={
            confirmed
              ? { value: confirmed.event.client.ref, label: confirmed.event.client.name, email: confirmed.event.client.email }
              : null
          }
        />
      </RecordFormDialog>
      {confirmed && (
        <BulkDatesDialog
          key={confirmed.place.id}
          open={bulkOpen}
          onOpenChange={setBulkOpen}
          confirmed={confirmed}
          formValues={form.getValues()}
          onDone={afterCreate}
        />
      )}
    </>
  )
}
