import type { ClientEventEntity, ClientEventPlaceEntity, MetaEntity } from '@cockpit/shared/api'
import { applyBookingEdit } from '../bookings/booking-draft'
import { forCustomer } from '../bookings/booking-prefill'
import type { TripFormValues } from '../bookings/trip-form-schema'

/** The event ticked on the Events page: its new bookings are made for it, at one of its places. */
export interface ActiveEvent {
  event: ClientEventEntity
  place: ClientEventPlaceEntity
}

/**
 * Draft values put under an event, at one of its places: its client, its country and area, and its first day unless
 * the draft already falls within its dates. Without an event, the draft is nobody's.
 */
export function forEventPlace(
  values: TripFormValues,
  active: ActiveEvent | null,
  meta: Pick<MetaEntity, 'countries' | 'vehicleTypes'> | undefined,
): TripFormValues {
  if (!active) return { ...forCustomer(values, ''), eventRef: '' }
  const { event, place } = active
  const draft = forCustomer(values, event.client.ref)
  const [first, last] = [place.startDate.slice(0, 10), place.endDate.slice(0, 10)]
  return {
    ...draft,
    // The timezone goes with the country, as when it is picked by hand.
    ...applyBookingEdit(
      draft,
      { kind: 'countryCode', value: place.countryCode },
      { countries: meta?.countries ?? [], vehicleTypes: meta?.vehicleTypes ?? [] },
    ),
    eventRef: event.ref,
    sticker: draft.eventRef === event.ref ? draft.sticker : '',
    countryCode: place.countryCode,
    area: place.area,
    pickupDate: draft.pickupDate >= first && draft.pickupDate <= last ? draft.pickupDate : first,
  }
}
