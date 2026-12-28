import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useParams } from 'react-router'
import { DateTime } from 'luxon'
import { toast } from 'sonner'
import {
  ApiError,
  driverAuthControllerLogout,
  getDriverAppControllerMyTripQueryKey,
  useDriverAppControllerMyTrip,
  useTripsControllerNotify,
  NotifyStepDtoStep,
  TripStepEntityStep,
  type PublicTripEntity,
} from '@cockpit/shared/api'
import { formatPhoneDisplay } from '@cockpit/shared'
import { getApiErrorMessage } from '@/lib/api-error'
import { Button } from '@/components/ui/button'
import { pickupLocalInstant } from '@/features/bookings/trip-display'
import { usePublicTripEvents } from './use-public-trip-events'
import { CockpitBand, PublicPageShell, PublicPageEmpty, InfoRow, StepIcon, TravelInfoBlock } from './public-trip-ui'
import { retryPublicQuery } from './retry-public-query'
import { DriverSignIn } from './driver-sign-in'
import { asDriver, clearDriverSession, loadDriverSession, type DriverSession } from './driver-session'

// Auto-recorded server-side (no button: transmitted as soon as the driver is
// assigned, received as soon as this page is opened) — see TripsService.getForDriver.
const AUTO_STEPS = [
  { key: TripStepEntityStep.TRANSMITTED, title: 'Sent to driver' },
  { key: TripStepEntityStep.RECEIVED, title: 'Received by driver' },
] as const

const ACTION_STEPS = [
  { key: NotifyStepDtoStep.ACCEPTED, title: 'Accepted by driver', sub: 'Confirm that you are taking this trip' },
  { key: NotifyStepDtoStep.ENROUTE, title: 'On the way', sub: 'Heading to the pickup point' },
  { key: NotifyStepDtoStep.ARRIVED, title: 'In position', sub: 'Arrived at the pickup point' },
  { key: NotifyStepDtoStep.ONBOARD, title: 'Passenger on board', sub: 'Departing for the destination' },
  { key: NotifyStepDtoStep.DROPPED, title: 'Drop-off completed', sub: 'Trip completed' },
] as const

function stepTime(steps: PublicTripEntity['steps'], step: string): string | null {
  const found = steps.find((s) => s.step === step)
  return found ? DateTime.fromISO(found.occurredAt).toFormat('HH:mm') : null
}

/**
 * The driver's link. Tied to their sign-in: the API opens the trip to its
 * assigned, active driver only (docs/feature-requests/driver-app-sign-in.md, section 7).
 */
export function DriverPage() {
  const { ref = '' } = useParams()
  const queryClient = useQueryClient()
  const [session, setSession] = useState(loadDriverSession)

  function forget() {
    clearDriverSession()
    // The next driver on this phone must not see this one's trip.
    queryClient.removeQueries({ queryKey: getDriverAppControllerMyTripQueryKey(ref) })
    setSession(null)
  }

  if (!session) return <DriverSignIn onSignedIn={setSession} />
  return <DriverTrip key={ref} tripRef={ref} session={session} onSignedOut={forget} />
}

const isUnauthorized = (error: unknown) => error instanceof ApiError && error.status === 401

function DriverTrip({
  tripRef: ref,
  session,
  onSignedOut,
}: {
  tripRef: string
  session: DriverSession
  onSignedOut: () => void
}) {
  // The app-wide default is retry: false (see lib/query-client.ts). A
  // transient failure (a driver's phone briefly losing signal, say) should
  // behave at least as well as the legacy's dumb 5s-polling reload did — see
  // retryPublicQuery.
  const request = asDriver(session)
  const query = useDriverAppControllerMyTrip(ref, { query: { retry: retryPublicQuery }, request })
  const notify = useTripsControllerNotify({ request })
  const [pendingStep, setPendingStep] = useState<NotifyStepDtoStep | null>(null)

  usePublicTripEvents(ref, () => void query.refetch())

  // Session over, or the driver was deactivated: back to the sign-in.
  const expired = isUnauthorized(query.error)
  useEffect(() => {
    if (expired) onSignedOut()
  }, [expired, onSignedOut])

  function signOut() {
    // Best effort: the phone forgets the session whatever the network says.
    driverAuthControllerLogout(request).catch(() => undefined)
    onSignedOut()
  }

  async function handleNotify(step: NotifyStepDtoStep) {
    setPendingStep(step)
    try {
      await notify.mutateAsync({ ref, data: { step } })
      void query.refetch()
    } catch (error) {
      if (isUnauthorized(error)) return onSignedOut()
      toast.error(getApiErrorMessage(error, 'Error sending notification.'))
      // Refused because the trip is no longer theirs: say so instead of the old page.
      void query.refetch()
    } finally {
      setPendingStep(null)
    }
  }

  if (query.isLoading || expired) {
    return (
      <PublicPageShell>
        <PublicPageEmpty>Loading…</PublicPageEmpty>
      </PublicPageShell>
    )
  }

  if (query.isError || !query.data) {
    return (
      <PublicPageShell>
        <PublicPageEmpty>
          {query.error instanceof ApiError && query.error.status === 404
            ? `Trip ${ref} is not assigned to you. It may have been cancelled or given to another driver: contact dispatch.`
            : 'The trip could not be loaded. Check your connection and reload the page.'}
        </PublicPageEmpty>
        <SignedInAs session={session} onSignOut={signOut} />
      </PublicPageShell>
    )
  }

  const trip = query.data
  const doneSteps = new Set(trip.steps.map((s) => s.step))
  const pickup = pickupLocalInstant(trip)

  return (
    <PublicPageShell>
      <CockpitBand>
        <p className="mt-4 text-xs font-medium tracking-wide uppercase opacity-80">Ref {trip.ref}</p>
        <h1 className="mt-1 text-lg font-semibold">Hello {trip.driverName || 'Driver'}</h1>
      </CockpitBand>

      {!trip.tracking && (
        <div className="border-warning/30 bg-warning/10 text-warning-foreground border-b px-6 py-3 text-xs">
          No WhatsApp message goes to the on-site contact for this trip: your steps are recorded.
        </div>
      )}

      <div className="space-y-2.5 border-b px-6 py-4 text-sm">
        <InfoRow label="Account" value={`${trip.clientName} (${trip.clientRef})`} />
        <InfoRow
          label="Passenger"
          value={`${trip.passengerName}${trip.paxCount ? ` · ${trip.paxCount} pax` : ''}`}
        />
        {trip.sticker && <InfoRow label="Sticker" value={trip.sticker} />}
        {trip.tracking && <InfoRow label="POC WhatsApp" value={`${trip.pocName ?? ''} (${formatPhoneDisplay(trip.pocPhone) || '—'})`} />}
        <InfoRow label="Date / time" value={`${pickup.toFormat('dd/MM/yyyy')} at ${pickup.toFormat('HH:mm')} (local time)`} />
        <TravelInfoBlock travel={trip.travel} />
        <InfoRow label="Pickup" value={trip.pickupLocation} />
        <InfoRow label="Destination" value={trip.dropoffLocation || '—'} />
        {trip.vehicleTypeName && <InfoRow label="Vehicle" value={trip.vehicleTypeName} />}
        {trip.instructions && <InfoRow label="Info" value={trip.instructions} />}
      </div>

      <div className="px-6">
        {AUTO_STEPS.map((step) => {
          const done = doneSteps.has(step.key)
          const time = stepTime(trip.steps, step.key)
          return (
            <div key={step.key} className="flex items-center gap-3.5 border-b py-3.5 opacity-70 last:border-b-0">
              <StepIcon done={done} step={step.key} />
              <div className="flex-1">
                <p className="text-sm font-semibold">{step.title}</p>
                <p className="text-muted-foreground text-xs">{done ? time : 'Automatic'}</p>
              </div>
            </div>
          )
        })}
        {ACTION_STEPS.map((step) => {
          const done = doneSteps.has(step.key)
          const time = stepTime(trip.steps, step.key)
          const actionLabel = done ? 'Resend' : trip.tracking ? 'Notify' : 'Mark'
          return (
            <div key={step.key} className="flex items-center gap-3.5 border-b py-3.5 last:border-b-0">
              <StepIcon done={done} step={step.key} />
              <div className="flex-1">
                <p className="text-sm font-semibold">{step.title}</p>
                <p className="text-muted-foreground text-xs">{step.sub}</p>
                {done && (
                  <p className="text-primary mt-0.5 text-xs font-semibold">
                    {trip.tracking ? 'Sent at' : 'Marked at'} {time}
                  </p>
                )}
              </div>
              <Button
                type="button"
                size="sm"
                variant={done ? 'secondary' : 'default'}
                disabled={pendingStep === step.key}
                aria-label={`${actionLabel} — ${step.title}`}
                onClick={() => void handleNotify(step.key)}
              >
                {pendingStep === step.key ? 'Sending…' : actionLabel}
              </Button>
            </div>
          )
        })}
      </div>

      <p className="text-muted-foreground px-6 py-4 text-xs leading-relaxed">
        {trip.tracking
          ? 'Each button automatically sends a WhatsApp message to the POC — no further action required.'
          : 'Tracking disabled: buttons just mark progress, without sending any WhatsApp message.'}
      </p>
      <SignedInAs session={session} onSignOut={signOut} />
    </PublicPageShell>
  )
}

function SignedInAs({ session, onSignOut }: { session: DriverSession; onSignOut: () => void }) {
  return (
    <div className="text-muted-foreground flex items-center justify-between gap-3 border-t px-6 py-3 text-xs">
      <span>Signed in as {session.name || 'driver'}</span>
      <Button type="button" size="sm" variant="ghost" onClick={onSignOut}>
        Sign out
      </Button>
    </div>
  )
}
