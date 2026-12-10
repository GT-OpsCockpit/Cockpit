import { Check, Plane } from 'lucide-react'
import type { TripEntity } from '@cockpit/shared/api'
import { itineraryLabel } from './trip-display'

/**
 * The Itinerary column: both ends shortened to fit, and the flight number
 * underneath when there is one.
 *
 * The flight is what the driver is actually waiting on at an airport pickup,
 * which is why the legacy printed it on its own line here (itineraryCell,
 * common.js:2618-2626) rather than leaving it inside the booking form.
 */
export function Itinerary({ trip, truncate = false }: { trip: TripEntity; truncate?: boolean }) {
  // Cut to one line with an ellipsis so a long address never runs into the next
  // column; the full addresses show in a tooltip on hover.
  const fullRoute = `${trip.pickupLocation} → ${trip.dropoffLocation ?? ''}`.trim()
  return (
    <>
      {truncate ? (
        <div className="max-w-[16rem] truncate" title={fullRoute}>
          {itineraryLabel(trip)}
        </div>
      ) : (
        itineraryLabel(trip)
      )}
      {(trip.flightNumber || trip.vipProviderId) && (
        <div className="text-muted-foreground flex items-center gap-2 text-[9.5px]">
          {trip.flightNumber && (
            <span className="flex items-center gap-1">
              <Plane className="size-2.5" aria-hidden="true" />
              {trip.flightNumber}
            </span>
          )}
          {trip.vipProviderId && <VipStatus trip={trip} />}
        </div>
      )}
    </>
  )
}

/**
 * "M&G" next to the flight when a VIP Meet & Greet service is booked: red until
 * the VIP company has validated it from the link in its email, then green with
 * a check — like the sub-contracting status.
 */
function VipStatus({ trip }: { trip: TripEntity }) {
  const confirmed = !!trip.vipConfirmedAt
  const details = confirmed
    ? `VIP M&G confirmed — meeting point: ${trip.vipMeetingPoint ?? '—'} · contact: ${trip.vipContactPhone ?? '—'}`
    : trip.vipEmailSentAt
      ? 'VIP M&G requested — waiting for the provider to validate'
      : 'VIP M&G requested — request not sent yet'
  return (
    <span
      className={`flex items-center gap-0.5 font-semibold ${confirmed ? 'text-green-600' : 'text-red-600'}`}
      title={details}
    >
      {confirmed && <Check className="size-2.5" aria-hidden="true" />}
      M&amp;G Service
    </span>
  )
}
