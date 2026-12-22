import { useState } from 'react'
import { useParams } from 'react-router'
import { DateTime } from 'luxon'
import { useClientTrackControllerGet, ClientTrackStatus, NotifyStepDtoStep, type PublicTripEntity } from '@cockpit/shared/api'
import { pickupLocalInstant } from '@/features/bookings/trip-display'
import { usePublicTripEvents } from './use-public-trip-events'
import { CockpitBand, PublicPageShell, PublicPageEmpty, InfoRow, StepIcon, TravelInfoBlock } from './public-trip-ui'
import { retryPublicQuery } from './retry-public-query'

// Fewer steps than the driver page: no "enroute" — matches the legacy
// dashboard.html, which never surfaced that intermediate step to the client.
const TRACK_STEPS = [
  { key: NotifyStepDtoStep.ACCEPTED, title: 'Trip accepted', sub: 'The driver has accepted the trip' },
  { key: NotifyStepDtoStep.ARRIVED, title: 'In position', sub: 'The driver has arrived' },
  { key: NotifyStepDtoStep.ONBOARD, title: 'Passenger picked up', sub: 'On the way to the destination' },
  { key: NotifyStepDtoStep.DROPPED, title: 'Dropped off', sub: 'Trip completed' },
] as const

function stepTime(steps: PublicTripEntity['steps'], step: string): string | null {
  const found = steps.find((s) => s.step === step)
  return found ? DateTime.fromISO(found.occurredAt).toFormat('HH:mm') : null
}

/**
 * The client tracking link emailed with the booking confirmation
 * (docs/feature-requests/client-email-confirmation.md): /track/<token>, where
 * the random token — not the guessable trip ref — opens the page. It works
 * until 72 h after the end of the service.
 */
export function TrackPage() {
  const { token = '' } = useParams()
  // See driver-page.tsx for why this overrides the app-wide retry: false.
  const query = useClientTrackControllerGet(token, { query: { retry: retryPublicQuery } })

  // The last ref the link showed: a cancelled booking hides it, yet a
  // reassignment can bring the link back. (A change of customer gives the
  // booking a new ref, and the API signals the old one too.)
  const [knownRef, setKnownRef] = useState('')
  const liveRef = query.data?.ref
  if (liveRef && liveRef !== knownRef) setKnownRef(liveRef)
  usePublicTripEvents(liveRef ?? knownRef, () => void query.refetch())

  if (query.isLoading) {
    return (
      <PublicPageShell>
        <PublicPageEmpty>Loading…</PublicPageEmpty>
      </PublicPageShell>
    )
  }

  if (query.isError || !query.data) {
    return (
      <PublicPageShell>
        <PublicPageEmpty>This tracking link is not valid.</PublicPageEmpty>
      </PublicPageShell>
    )
  }

  if (query.data.status !== ClientTrackStatus.ACTIVE || !query.data.trip) {
    const cancelled = query.data.status === ClientTrackStatus.CANCELLED
    return (
      <PublicPageShell>
        <div className="space-y-2 px-6 py-10 text-center">
          <p className="text-base font-semibold">
            {cancelled ? 'This trip has been cancelled' : 'This tracking link has expired'}
          </p>
          <p className="text-muted-foreground text-sm">
            {cancelled
              ? 'Please contact the dispatch team if you need information about this booking.'
              : 'Tracking links stay active until 72 hours after the end of the service. Please contact the dispatch team if you need information about this trip.'}
          </p>
        </div>
      </PublicPageShell>
    )
  }

  const { trip, eta } = query.data
  const doneSteps = new Set(trip.steps.map((s) => s.step))
  const pickup = pickupLocalInstant(trip)

  return (
    <PublicPageShell>
      <CockpitBand>
        <p className="mt-4 flex items-center gap-1.5 text-xs font-medium tracking-wide uppercase opacity-80">
          <span className="bg-success size-2 animate-pulse rounded-full" aria-hidden />
          Ref {trip.ref} — live tracking
        </p>
        <h1 className="mt-1 text-lg font-semibold">{trip.passengerName || trip.clientName}</h1>
      </CockpitBand>

      <div className="space-y-2.5 border-b px-6 py-4 text-sm">
        {/* First: an agency follows many cars, and the sticker says which one this is. */}
        {trip.sticker && <InfoRow label="Sticker" value={trip.sticker} />}
        <InfoRow label="Account" value={`${trip.clientName} (${trip.clientRef})`} />
        <InfoRow label="Driver" value={trip.driverName || 'To be confirmed'} />
        <InfoRow label="Date / time" value={`${pickup.toFormat('dd/MM/yyyy')} at ${pickup.toFormat('HH:mm')} (local time)`} />
        <TravelInfoBlock travel={trip.travel} />
        {eta && (
          // Same green as the email's ETA box (client-eta.md).
          <div className="-mx-2 rounded-md bg-[#eef6f0] px-2 py-1.5">
            <InfoRow label={eta.label} value={eta.value} />
          </div>
        )}
        <InfoRow label="Pickup" value={trip.pickupLocation} />
        <InfoRow label="Destination" value={trip.dropoffLocation || '—'} />
        {trip.vehicleTypeName && <InfoRow label="Vehicle" value={trip.vehicleTypeName} />}
      </div>

      <div className="px-6">
        {TRACK_STEPS.map((step) => {
          const done = doneSteps.has(step.key)
          const time = stepTime(trip.steps, step.key)
          return (
            <div key={step.key} className="flex items-center gap-3.5 border-b py-3.5 last:border-b-0">
              <StepIcon done={done} step={step.key} />
              <div className="flex-1">
                <p className="text-sm font-semibold">{step.title}</p>
                <p className="text-muted-foreground text-xs">{step.sub}</p>
                {done && <p className="text-primary mt-0.5 text-xs font-semibold">Confirmed at {time}</p>}
              </div>
            </div>
          )
        })}
      </div>

      <p className="text-muted-foreground px-6 py-4 text-xs leading-relaxed">
        Updates live — no need to refresh this page.
      </p>
    </PublicPageShell>
  )
}
