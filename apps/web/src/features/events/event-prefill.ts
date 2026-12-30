import type { MetaEntity } from '@cockpit/shared/api'
import { applyBookingEdit } from '../bookings/booking-draft'
import { forCustomer } from '../bookings/booking-prefill'
import type { TripFormValues } from '../bookings/trip-form-schema'
import type { ConfirmedEvent } from './event-select-panel'

/**
 * Draft values put under an event, at one of its places: its client, its country and area, and its first day unless
 * the draft already falls within its dates. Without an event, the draft is nobody's.
 */
export function forEventPlace(
  values: TripFormValues,
  confirmed: ConfirmedEvent | null,
  meta: Pick<MetaEntity, 'countries' | 'vehicleTypes'> | undefined,
): TripFormValues {
  if (!confirmed) return { ...forCustomer(values, ''), eventRef: '' }
  const { event, place } = confirmed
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
