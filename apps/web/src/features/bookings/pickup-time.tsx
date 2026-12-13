import { DateTime } from 'luxon'
import type { TripEntity } from '@cockpit/shared/api'
import { displayPickup, pickupLocalInstant } from './trip-display'

/**
 * The estimated drop-off, in the trip's local time — "16:48", or
 * "00:35 (J+1)" when it falls on the next day. Null when the API could not
 * estimate it.
 */
export function estimatedEndLabel(trip: Pick<TripEntity, 'pickupAt' | 'timezone' | 'estimatedEndAt'>): string | null {
  if (!trip.estimatedEndAt) return null
  const start = pickupLocalInstant(trip)
  const end = DateTime.fromISO(trip.estimatedEndAt, { zone: start.zone })
  const days = Math.round(end.startOf('day').diff(start.startOf('day'), 'days').days)
  return `${end.toFormat('HH:mm')}${days > 0 ? ` (J+${days})` : ''}`
}

/**
 * A booking's pickup, stated twice: in its own local time, and underneath, the
 * same moment in Paris.
 *
 * The desk is in Paris and the bookings are not — the second line is how a
 * dispatcher reads a list spanning several timezones against their own clock,
 * which is why the legacy rendered both on every row that shows a pickup
 * (displayPickup, common.js:1903-1910). "LT" marks the first line as local so
 * the two are never confused.
 */
export function PickupTime({ trip, withEstimatedEnd = false }: { trip: TripEntity; withEstimatedEnd?: boolean }) {
  const { local, paris } = displayPickup(trip)
  // Bookings list and booking page: the estimated drop-off follows the pickup.
  const end = withEstimatedEnd ? estimatedEndLabel(trip) : null
  return (
    <>
      {local} LT
      {end && (
        <span className="text-muted-foreground" title="Estimated drop-off (driving time + margin)">
          {' '}
          → {end}
        </span>
      )}
      <div className="text-muted-foreground">{paris} Paris</div>
    </>
  )
}
