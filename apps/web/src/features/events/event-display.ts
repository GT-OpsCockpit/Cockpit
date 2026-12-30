import { eventStatus, type EventStatus } from '@cockpit/shared'
import type { ClientEventEntity, ClientEventPlaceEntity } from '@cockpit/shared/api'
import { formatDate } from '@/lib/utils'
import { todayParis } from '../bookings/trip-display'

export const EVENT_STATUS_LABELS: Record<EventStatus, string> = {
  UPCOMING: 'Upcoming',
  ONGOING: 'Ongoing',
  TO_VALIDATE: 'To validate',
  VALIDATED: 'Validated',
}

export const statusOf = (event: ClientEventEntity) => eventStatus(event, todayParis())

type PlaceLike = Pick<ClientEventPlaceEntity, 'countryCode' | 'area' | 'startDate' | 'endDate'>

export const placeName = (place: Pick<PlaceLike, 'countryCode' | 'area'>) => `${place.area} (${place.countryCode})`

export const placeDates = (place: PlaceLike) => `${formatDate(place.startDate)} → ${formatDate(place.endDate)}`

export const placeLabel = (place: PlaceLike) => `${placeName(place)} · ${placeDates(place)}`

// What waits for someone first, then what is on, then what is coming.
const STATUS_ORDER: EventStatus[] = ['TO_VALIDATE', 'ONGOING', 'UPCOMING', 'VALIDATED']

/** The Events page's order: what waits to be validated on top, then by start date. */
export function sortEvents(events: ClientEventEntity[]): ClientEventEntity[] {
  const firstDay = (e: ClientEventEntity) => e.places.map((p) => p.startDate).sort()[0]
  return [...events].sort(
    (a, b) =>
      STATUS_ORDER.indexOf(statusOf(a)) - STATUS_ORDER.indexOf(statusOf(b)) || firstDay(a).localeCompare(firstDay(b)),
  )
}
