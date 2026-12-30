import { z } from 'zod'
import type { ClientEventEntity, ClientEventPlaceDto } from '@cockpit/shared/api'
import { addRequiredFieldIssues } from '@/lib/required-fields-issues'

export const eventFormSchema = z.object({
  name: z.string().trim().min(1, 'Event name is required.'),
  clientRef: z.string().min(1, 'Client is required.'),
  places: z
    .array(
      z
        .object({
          /** Empty for a place being added. */
          id: z.string(),
          countryCode: z.string(),
          area: z.string(),
          startDate: z.string(),
          endDate: z.string(),
        })
        .superRefine((place, ctx) => addRequiredFieldIssues('eventPlace', place, ctx)),
    )
    .min(1),
})

export type EventFormValues = z.infer<typeof eventFormSchema>

export const emptyPlace = () => ({ id: '', countryCode: '', area: '', startDate: '', endDate: '' })

export const eventFormDefaults = (): EventFormValues => ({ name: '', clientRef: '', places: [emptyPlace()] })

export function eventToFormValues(event: ClientEventEntity): EventFormValues {
  return {
    name: event.name,
    clientRef: event.client.ref,
    places: event.places.map((p) => ({
      id: p.id,
      countryCode: p.countryCode,
      area: p.area,
      // Date columns come as full instants; <input type="date"> wants the day.
      startDate: p.startDate.slice(0, 10),
      endDate: p.endDate.slice(0, 10),
    })),
  }
}

export const toPlaceDtos = (values: EventFormValues): ClientEventPlaceDto[] =>
  values.places.map(({ id, ...place }) => ({ ...place, id: id || undefined }))
