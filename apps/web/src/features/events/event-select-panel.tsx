import { useEffect, useState } from 'react'
import type { ClientEventEntity, ClientEventPlaceEntity } from '@cockpit/shared/api'
import { EventCombobox, eventLabel } from '@/components/event-combobox'
import { FilterField } from '@/components/filter-field'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { placeLabel } from './event-display'

/** The event the page's new bookings are made for, at one of its places. */
export interface ConfirmedEvent {
  event: ClientEventEntity
  place: ClientEventPlaceEntity
}

/**
 * "Select event" panel (events.html:34-61 + L305-346) — pick an event and, when
 * it happens in several places, which one; then Confirm locks the creation
 * form's Customer to the event's client. Confirming another event later just
 * re-targets the lock (there's no "unconfirm" — same as legacy, this page is
 * scoped to event bookings).
 *
 * Renders its fields alone, without a card of its own: EventsPage sits them and
 * the ride filters in one <FilterCard> — choosing the event and narrowing its
 * rides are one gesture, and two stacked cards said otherwise.
 */
export function EventSelectPanel({
  confirmed,
  onConfirm,
}: {
  confirmed: ConfirmedEvent | null
  onConfirm: (confirmed: ConfirmedEvent) => void
}) {
  const [picked, setPicked] = useState<ConfirmedEvent | null>(confirmed)
  // Follows what the page decides: an event just created, edited or deleted.
  useEffect(() => setPicked(confirmed), [confirmed])

  const places = picked?.event.places ?? []

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end lg:grid-cols-4">
      <FilterField label="Event" htmlFor="event-select-event">
        <EventCombobox
          id="event-select-event"
          value={picked?.event.ref ?? ''}
          onChange={(_ref, event) => setPicked(event && { event, place: event.places[0] })}
          query={{ status: 'open' }}
          placeholder="Choose an event…"
          selectedLabel={picked ? eventLabel(picked.event) : undefined}
        />
      </FilterField>
      <FilterField label="Client" htmlFor="event-select-client">
        <Input id="event-select-client" disabled value={picked?.event.client.name ?? ''} placeholder="—" />
      </FilterField>
      <FilterField label="Place and dates" htmlFor="event-select-place">
        {places.length > 1 ? (
          <Select
            value={picked!.place.id}
            onValueChange={(id) => setPicked({ event: picked!.event, place: places.find((p) => p.id === id)! })}
          >
            <SelectTrigger id="event-select-place" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {places.map((place) => (
                <SelectItem key={place.id} value={place.id}>
                  {placeLabel(place)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <Input id="event-select-place" disabled value={picked ? placeLabel(picked.place) : ''} placeholder="—" />
        )}
      </FilterField>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={() => setPicked(null)}>
          Cancel
        </Button>
        <Button type="button" disabled={!picked} onClick={() => picked && onConfirm(picked)}>
          Confirm
        </Button>
      </div>
    </div>
  )
}
