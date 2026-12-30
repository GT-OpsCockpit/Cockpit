import { useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { ArrowLeft, Image, Pencil, Send, UserPlus, X } from 'lucide-react'
import { toast } from 'sonner'
import type { TripEntity } from '@cockpit/shared/api'
import { useTripsControllerList } from '@cockpit/shared/api'
import { clientDisplayName, isLocalTrip, partnerTotal, payoutsOf } from '@cockpit/shared'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { AdvanceStepConfirmDialog } from './advance-step-confirm-dialog'
import { BookingAssignDialog } from './booking-assign-dialog'
import { BookingCancelDialog } from './booking-cancel-dialog'
import { BookingEditDialog } from './booking-edit-dialog'
import { DispatchDialog } from './send-booking-dialog'
import { NameboardUploadDialog } from './nameboard-upload-dialog'
import { StatusBadge } from './status-badge'
import { TripTrail } from '@/features/live-map/trip-trail'
import { StepTimeline } from './step-timeline'
import { PickupTime } from './pickup-time'
import { fleetVehicleLabel, tripDriverName } from './trip-display'
import { dispatchButtonState, isTripCompleted } from './trip-status'
import { useTripEvents } from './use-trip-events'

/**
 * One booking on its own page: everything the table row squeezes into small
 * columns, in a layout that reads on a phone, with every row action (edit,
 * assign, send to the driver, nameboard, cancel) as a labelled button.
 * Reached from the eye button of a row.
 */
export function BookingDetailPage() {
  useTripEvents()
  const { ref = '' } = useParams()
  // Same rule as the other screens: state the category — the API's 'daily'
  // default would hide an Events booking.
  const trips = useTripsControllerList({ period: 'all', category: 'all' })
  const trip = trips.data?.find((t) => t.ref === ref) ?? null

  const [dispatchTarget, setDispatchTarget] = useState<TripEntity | null>(null)
  const [editTarget, setEditTarget] = useState<TripEntity | null>(null)
  const [assignTarget, setAssignTarget] = useState<TripEntity | null>(null)
  const [cancelTarget, setCancelTarget] = useState<TripEntity | null>(null)
  const [advanceTarget, setAdvanceTarget] = useState<TripEntity | null>(null)
  const [nameboardTarget, setNameboardTarget] = useState<TripEntity | null>(null)

  return (
    <div className="grid gap-4">
      <Link to="/bookings" className="text-muted-foreground hover:text-foreground flex items-center gap-1 text-sm">
        <ArrowLeft className="size-4" />
        Bookings
      </Link>

      {trips.isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : !trip ? (
        <p className="text-muted-foreground text-sm">Booking {ref} not found.</p>
      ) : (
        <Detail
          trip={trip}
          onEdit={setEditTarget}
          onAssign={setAssignTarget}
          onDispatch={setDispatchTarget}
          onCancel={setCancelTarget}
          onAdvance={setAdvanceTarget}
          onNameboard={setNameboardTarget}
        />
      )}

      <DispatchDialog trip={dispatchTarget} onOpenChange={(open) => !open && setDispatchTarget(null)} />
      <BookingEditDialog trip={editTarget} onOpenChange={(open) => !open && setEditTarget(null)} />
      <BookingAssignDialog trip={assignTarget} onOpenChange={(open) => !open && setAssignTarget(null)} />
      <BookingCancelDialog trip={cancelTarget} onOpenChange={(open) => !open && setCancelTarget(null)} />
      <AdvanceStepConfirmDialog trip={advanceTarget} onOpenChange={(open) => !open && setAdvanceTarget(null)} />
      <NameboardUploadDialog trip={nameboardTarget} onOpenChange={(open) => !open && setNameboardTarget(null)} />
    </div>
  )
}

function Detail({
  trip,
  onEdit,
  onAssign,
  onDispatch,
  onCancel,
  onAdvance,
  onNameboard,
}: {
  trip: TripEntity
  onEdit: (t: TripEntity) => void
  onAssign: (t: TripEntity) => void
  onDispatch: (t: TripEntity) => void
  onCancel: (t: TripEntity) => void
  onAdvance: (t: TripEntity) => void
  onNameboard: (t: TripEntity) => void
}) {
  const isLocal = isLocalTrip(trip)
  const account = clientDisplayName(trip.client)
  const send = dispatchButtonState(trip, isLocal)
  const completed = isTripCompleted(trip)
  const partnerName = trip.directPartner?.companyName ?? trip.directPartner?.contactName ?? null

  const handleSend = () => {
    if (send.dimmed) {
      toast.warning(send.title)
      onAssign(trip)
      return
    }
    onDispatch(trip)
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold">{trip.ref}</h1>
        <StatusBadge trip={trip} onAdvance={onAdvance} />
      </div>

      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <Button variant="outline" onClick={() => onEdit(trip)}>
          <Pencil className="size-4" />
          Edit
        </Button>
        <Button variant="outline" onClick={() => onAssign(trip)}>
          <UserPlus className="size-4" />
          Assign
        </Button>
        <Button variant="outline" disabled={send.disabled} title={send.title} onClick={handleSend}>
          <Send className="size-4" />
          Send to driver
        </Button>
        <Button variant="outline" onClick={() => onNameboard(trip)}>
          <Image className="size-4" />
          {trip.nameboardUrl ? 'Nameboard' : 'Add nameboard'}
        </Button>
        <Button
          variant="outline"
          className="text-destructive col-span-2"
          disabled={completed}
          title={completed ? 'A completed trip cannot be cancelled' : 'Cancel'}
          onClick={() => onCancel(trip)}
        >
          <X className="size-4" />
          Cancel booking
        </Button>
      </div>

      <Section title="Trip">
        <Row label="Pickup">
          <PickupTime trip={trip} withEstimatedEnd />
        </Row>
        <Row label="From">{trip.pickupLocation}</Row>
        <Row label="To">{trip.dropoffLocation ?? '—'}</Row>
        <Row label="Service">{trip.service}{trip.hours ? ` · ${trip.hours} h` : ''}</Row>
        {trip.flightNumber && <Row label="Flight">{trip.flightNumber}</Row>}
        {trip.trainNumber && <Row label="Train">{trip.trainNumber}</Row>}
        {trip.fboAddress && <Row label="FBO">{trip.fboAddress}</Row>}
        {trip.tailNbr && <Row label="Tail nbr">{trip.tailNbr}</Row>}
        {trip.instructions && <Row label="Instructions">{trip.instructions}</Row>}
      </Section>

      <section className="bg-card rounded-lg border">
        <h2 className="border-b px-4 py-2 text-sm font-semibold">Progress</h2>
        <StepTimeline trip={trip} className="max-w-md px-4 py-3 text-sm" />
      </section>

      <TripTrail trip={trip} />

      <Section title="Customer">
        <Row label="Account">
          {account}
        </Row>
        {trip.event && <Row label="Event">{`${trip.event.name} (${trip.event.ref})`}</Row>}
        <Row label="Passenger">{trip.passengerName}</Row>
        {trip.sticker && <Row label="Sticker">{trip.sticker}</Row>}
        {trip.pocName && (
          <Row label="Contact">
            {trip.pocName}
            {trip.pocPhone ? ` · ${trip.pocPhone}` : ''}
          </Row>
        )}
        <Row label="Pax / bags">
          {trip.paxCount ?? '?'} pax{trip.luggageCount != null ? ` · ${trip.luggageCount} bags` : ''}
        </Row>
        <Row label="Billing">{trip.billing}</Row>
        {trip.priceEur && <Row label="Price">{trip.priceEur} €</Row>}
        {trip.extras.map((extra, i) => (
          <Row key={i} label={i === 0 ? 'Extras' : ''}>
            {extra.description} · {Number(extra.quantity)} × {Number(extra.unitPriceEur).toFixed(2)} € {extra.incVat ? 'gross' : 'net'}
          </Row>
        ))}
      </Section>

      <Section title="Vehicle & driver">
        <Row label="Vehicle type">{trip.vehicleType?.name ?? '—'}</Row>
        {isLocal && <Row label="Reg Nbr">{fleetVehicleLabel(trip)}</Row>}
        <Row label="Driver">{tripDriverName(trip) ?? '—'}</Row>
        {trip.subContractor && (
          <>
            <Row label="Sub-contractor">{partnerName ?? tripDriverName(trip) ?? 'Yes'}</Row>
            {trip.partnerRateEur && (
              <Row label="Partner rate">
                {trip.partnerRateEur} € {trip.partnerRateIncVat ? 'VAT incl.' : 'VAT excl.'}
              </Row>
            )}
            {payoutsOf(trip.extras).length > 0 && (
              <Row label="Partner total">
                {partnerTotal({
                  rate: trip.partnerRateEur != null ? Number(trip.partnerRateEur) : null,
                  hours: trip.hours,
                  service: trip.service,
                  incVat: trip.partnerRateIncVat,
                  extras: trip.extras,
                })?.toFixed(2)}{' '}
                € {trip.partnerRateIncVat ? 'VAT incl.' : 'VAT excl.'}, payouts included
              </Row>
            )}
          </>
        )}
      </Section>

      {trip.vipProviderId && (
        <Section title="Meet & Greet">
          <Row label="Status">
            {trip.vipConfirmedAt ? 'Confirmed by the provider' : trip.vipEmailSentAt ? 'Waiting for the provider' : 'Request not sent yet'}
          </Row>
          {trip.vipMeetingPoint && <Row label="Meeting point">{trip.vipMeetingPoint}</Row>}
          {trip.vipContactPhone && <Row label="On-site contact">{trip.vipContactPhone}</Row>}
        </Section>
      )}
    </>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="bg-card rounded-lg border">
      <h2 className="border-b px-4 py-2 text-sm font-semibold">{title}</h2>
      <dl className="divide-y">{children}</dl>
    </section>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[7.5rem_1fr] gap-3 px-4 py-2 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  )
}
