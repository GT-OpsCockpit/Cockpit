import type { LatLngTuple } from 'leaflet'
import { useTripsControllerPositions, type TripEntity } from '@cockpit/shared/api'
import { STEP_LABELS } from '@/features/bookings/trip-status'
import { stepTimes } from '@/features/bookings/step-timeline'
import { PositionsMap } from './positions-map'

/** The driver's trail and step points on a booking (trail kept 30 days). */
export function TripTrail({ trip }: { trip: TripEntity }) {
  const { data: trail = [] } = useTripsControllerPositions(trip.ref)
  const times = stepTimes(trip)
  const points = trip.steps.flatMap((s) =>
    s.lat != null && s.lng != null
      ? [
          {
            id: s.step,
            lat: s.lat,
            lng: s.lng,
            label: `${STEP_LABELS[s.step]} ${times.find((t) => t.step === s.step)?.local ?? ''}`.trim(),
            tone: 'ok' as const,
          },
        ]
      : [],
  )
  if (points.length === 0 && trail.length === 0) return null
  return (
    <section aria-label="Driver’s trail" className="bg-card rounded-lg border">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b px-4 py-2">
        <h2 className="text-sm font-semibold">Driver’s trail</h2>
        <span className="text-muted-foreground text-xs">Kept 30 days · step points kept with the booking</span>
      </div>
      <div className="h-96 p-3">
        <PositionsMap points={points} trail={trail.map((p): LatLngTuple => [p.lat, p.lng])} />
      </div>
    </section>
  )
}
