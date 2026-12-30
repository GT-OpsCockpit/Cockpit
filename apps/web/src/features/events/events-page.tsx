import { useMemo, useState } from 'react'
import { Plus } from 'lucide-react'
import type { ClientEventEntity, TripEntity } from '@cockpit/shared/api'
import { useClientEventsControllerList, useTripsControllerList } from '@cockpit/shared/api'
import { AdvanceStepConfirmDialog } from '../bookings/advance-step-confirm-dialog'
import { BookingCancelDialog } from '../bookings/booking-cancel-dialog'
import { BookingEditDialog } from '../bookings/booking-edit-dialog'
import { BookingsTable } from '../bookings/bookings-table'
import { DispatchDialog } from '../bookings/send-booking-dialog'
import { NameboardUploadDialog } from '../bookings/nameboard-upload-dialog'
import { useTripEvents } from '../bookings/use-trip-events'
import { EventBookingDialog } from './event-booking-dialog'
import { EventEditDialog, EventNewDialog } from './event-form-dialogs'
import { EventOverviewDialog } from './event-overview-dialog'
import { EventsTable } from './events-table'
import { EventFiltersBar } from './event-filters-bar'
import { applyEventFilters, defaultEventFilters } from './event-filters'
import type { ActiveEvent } from './event-prefill'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { eventLabel } from '@/components/event-combobox'
import { FilterCard } from '@/components/filter-card'
import { PageTitle } from '@/components/layout/page-title'
import { filtersChanged } from '@/lib/utils'

// The most the API serves at once; validated events are only listed on demand.
const EVENTS_LIMIT = 100

export function EventsPage() {
  useTripEvents()

  const [active, setActive] = useState<ActiveEvent | null>(null)
  const [showValidated, setShowValidated] = useState(false)
  const [overviewTarget, setOverviewTarget] = useState<ClientEventEntity | null>(null)
  const [eventEditTarget, setEventEditTarget] = useState<ClientEventEntity | null>(null)
  const events = useClientEventsControllerList({ ...(!showValidated && { status: 'open' }), limit: EVENTS_LIMIT })

  // What is on screen follows a saved event; bookings are no longer made for a validated or deleted one.
  const onEventChanged = (ref: string, event: ClientEventEntity | null) => {
    setOverviewTarget((shown) => (shown?.ref === ref ? event : shown))
    setActive((current) => {
      if (current?.event.ref !== ref) return current
      if (!event || event.validatedAt) return null
      return { event, place: event.places.find((p) => p.id === current.place.id) ?? event.places[0] }
    })
  }

  const [createOpen, setCreateOpen] = useState(false)
  const [filters, setFilters] = useState(defaultEventFilters())
  const hasActiveFilters = filtersChanged(filters, defaultEventFilters())
  const resetFilters = () => setFilters(defaultEventFilters())

  // Bounded by the server-side `category` filter (same mechanism Planning's
  // Daily/Event/All toggle uses) — `period: 'all'` because event bookings are
  // spread across an arbitrary date range chosen in the Search block below,
  // not a live rolling window like Bookings.
  const trips = useTripsControllerList({ category: 'event', period: 'all' })
  const [dispatchTarget, setDispatchTarget] = useState<TripEntity | null>(null)
  const [editTarget, setEditTarget] = useState<TripEntity | null>(null)
  const [cancelTarget, setCancelTarget] = useState<TripEntity | null>(null)
  const [advanceTarget, setAdvanceTarget] = useState<TripEntity | null>(null)
  const [nameboardTarget, setNameboardTarget] = useState<TripEntity | null>(null)

  const filteredTrips = useMemo(() => applyEventFilters(trips.data ?? [], filters), [trips.data, filters])

  return (
    <div className="grid gap-6">
      <div className="flex items-center justify-between">
        <PageTitle />
        <div className="flex flex-wrap justify-end gap-2">
          <EventNewDialog onCreated={(event) => setActive({ event, place: event.places[0] })} />
          <Button disabled={!active} onClick={() => setCreateOpen(true)}>
            <Plus className="size-4" />
            New booking
          </Button>
        </div>
      </div>

      <div className="grid gap-2">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Events</h2>
            <p className="text-muted-foreground text-sm">
              {active ? `New bookings are for ${eventLabel(active.event)}.` : 'Tick an event to make a new booking for it.'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Checkbox id="ev-show-validated" checked={showValidated} onCheckedChange={(c) => setShowValidated(c === true)} />
            <Label htmlFor="ev-show-validated">Show validated</Label>
          </div>
        </div>
        <EventsTable
          events={events.data?.data ?? []}
          loading={events.isPending}
          activeRef={active?.event.ref ?? null}
          onActivate={(event) => setActive(event && { event, place: event.places[0] })}
          onOverview={setOverviewTarget}
          onEdit={setEventEditTarget}
        />
      </div>

      <FilterCard hasActiveFilters={hasActiveFilters} onReset={resetFilters}>
        <EventFiltersBar filters={filters} onChange={setFilters} />
      </FilterCard>

      <div className="grid gap-2">
        <h2 className="text-lg font-semibold">Ride list</h2>
        <BookingsTable
          trips={filteredTrips}
          variant="local"
          onEdit={setEditTarget}
          onCancel={setCancelTarget}
          onDispatch={setDispatchTarget}
          onAdvance={setAdvanceTarget}
          onNameboard={setNameboardTarget}
          hasActiveFilters={hasActiveFilters}
          onResetFilters={resetFilters}
        />
      </div>

      <EventBookingDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        active={active}
        onPlaceChange={(place) => setActive((current) => current && { ...current, place })}
      />
      <EventOverviewDialog
        event={overviewTarget}
        onOpenChange={(open) => !open && setOverviewTarget(null)}
        onEdit={(event) => {
          setOverviewTarget(null)
          setEventEditTarget(event)
        }}
        onChanged={onEventChanged}
      />
      <EventEditDialog
        event={eventEditTarget}
        onOpenChange={(open) => !open && setEventEditTarget(null)}
        onChanged={onEventChanged}
      />
      <DispatchDialog trip={dispatchTarget} onOpenChange={(open) => !open && setDispatchTarget(null)} />
      <BookingEditDialog trip={editTarget} onOpenChange={(open) => !open && setEditTarget(null)} />
      <BookingCancelDialog trip={cancelTarget} onOpenChange={(open) => !open && setCancelTarget(null)} />
      <AdvanceStepConfirmDialog trip={advanceTarget} onOpenChange={(open) => !open && setAdvanceTarget(null)} />
      <NameboardUploadDialog trip={nameboardTarget} onOpenChange={(open) => !open && setNameboardTarget(null)} />
    </div>
  )
}
