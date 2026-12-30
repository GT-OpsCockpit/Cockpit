import { useState } from 'react'
import { CalendarPlus } from 'lucide-react'
import {
  getClientEventsControllerListQueryKey,
  useClientEventsControllerCreate,
  useClientEventsControllerDelete,
  useClientEventsControllerUpdate,
} from '@cockpit/shared/api'
import type { ClientEventEntity } from '@cockpit/shared/api'
import { useRecordForm } from '@/lib/use-record-form'
import { PermanentDeleteAction } from '@/components/permanent-delete-action'
import { RecordFormDialog } from '@/components/record-form-dialog'
import { Button } from '@/components/ui/button'
import { EventFormFields } from './event-form-fields'
import { eventFormDefaults, eventFormSchema, eventToFormValues, toPlaceDtos, type EventFormValues } from './event-form-schema'
import { EventReactivationDialog } from './event-reactivation-dialog'

/** "New event", attached to a client (docs/feature-requests/client-events.md). */
export function EventNewDialog({ onCreated }: { onCreated: (event: ClientEventEntity) => void }) {
  const [open, setOpen] = useState(false)
  const [reactivationTarget, setReactivationTarget] = useState<ClientEventEntity | null>(null)
  const createEvent = useClientEventsControllerCreate()

  const record = useRecordForm<EventFormValues, ClientEventEntity>({
    schema: eventFormSchema,
    defaultValues: eventFormDefaults(),
    submit: (values) =>
      createEvent.mutateAsync({ data: { clientRef: values.clientRef, name: values.name, places: toPlaceDtos(values) } }),
    success: (event) => `Event ${event.ref} created.`,
    error: 'Error creating the event.',
    invalidate: [getClientEventsControllerListQueryKey()],
    close: () => setOpen(false),
    onSuccess: (event) => {
      onCreated(event)
      // A returning event often has a crew already on file from its previous
      // edition — offer to relink it (offerEventReactivation, common.js:3912).
      setReactivationTarget(event)
    },
  })

  return (
    <>
      <RecordFormDialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next)
          if (!next) record.reset()
        }}
        title="New event"
        trigger={
          <Button variant="outline">
            <CalendarPlus className="size-4" />
            New event
          </Button>
        }
        record={record}
        submitLabel="Create"
        layout="scroll-body"
        contentClassName="sm:max-w-4xl"
      >
        <EventFormFields form={record.form} />
      </RecordFormDialog>
      <EventReactivationDialog event={reactivationTarget} onClose={() => setReactivationTarget(null)} />
    </>
  )
}

export function EventEditDialog({
  event,
  onOpenChange,
  onChanged,
}: {
  event: ClientEventEntity | null
  onOpenChange: (open: boolean) => void
  /** Saved, or null once deleted. */
  onChanged: (ref: string, event: ClientEventEntity | null) => void
}) {
  const updateEvent = useClientEventsControllerUpdate()
  const deleteEvent = useClientEventsControllerDelete()

  const record = useRecordForm<EventFormValues, ClientEventEntity>({
    schema: eventFormSchema,
    values: event ? eventToFormValues(event) : eventFormDefaults(),
    submit: (values) => updateEvent.mutateAsync({ ref: event!.ref, data: { name: values.name, places: toPlaceDtos(values) } }),
    success: (saved) => `Event ${saved.ref} updated.`,
    error: 'Error updating the event.',
    invalidate: [getClientEventsControllerListQueryKey()],
    close: () => onOpenChange(false),
    onSuccess: (saved) => onChanged(saved.ref, saved),
    disabled: !event,
  })

  return (
    <RecordFormDialog
      open={!!event}
      onOpenChange={onOpenChange}
      title={`Edit event${event ? ` — ${event.ref}` : ''}`}
      record={record}
      layout="scroll-body"
      contentClassName="sm:max-w-4xl"
      actions={
        event && (
          <PermanentDeleteAction
            label={`event ${event.ref}`}
            description={`${event.name} will be removed for good. Refused if any booking, driver or vehicle still refers to it.`}
            onDelete={() => deleteEvent.mutateAsync({ ref: event.ref })}
            invalidateKey={getClientEventsControllerListQueryKey()}
            onDeleted={() => {
              onChanged(event.ref, null)
              onOpenChange(false)
            }}
          />
        )
      }
    >
      <EventFormFields form={record.form} clientLabel={event ? `${event.client.name} (${event.client.ref})` : ''} />
    </RecordFormDialog>
  )
}
