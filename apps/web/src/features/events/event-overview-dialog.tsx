import { ArrowRight, Pencil, RotateCcw } from 'lucide-react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import {
  getClientEventsControllerListQueryKey,
  getClientEventsControllerOverviewQueryKey,
  getInvoicesControllerDefaultPeriodQueryKey,
  getTripsControllerListQueryKey,
  useClientEventsControllerOverview,
  useClientEventsControllerReopen,
  useClientEventsControllerValidate,
  useTripsControllerList,
} from '@cockpit/shared/api'
import type { ClientEventEntity } from '@cockpit/shared/api'
import { getApiErrorMessage } from '@/lib/api-error'
import { queryClient } from '@/lib/query-client'
import { formatDate } from '@/lib/utils'
import { TableCard } from '@/components/table-card'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Spinner } from '@/components/ui/spinner'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Itinerary } from '../bookings/itinerary'
import { PickupTime } from '../bookings/pickup-time'
import { StatusBadge } from '../bookings/status-badge'
import { eventBookingsView } from '../bookings/trip-views'
import { amountInfo } from '../invoicing/amount-info'
import { placeLabel, statusOf } from './event-display'

/**
 * What is looked at once an event is over: its bookings, what is unfinished and
 * the total. Validating it is what lets the bookings into Invoicing
 * (docs/feature-requests/client-events.md).
 */
export function EventOverviewDialog({
  event,
  onOpenChange,
  onEdit,
  onChanged,
}: {
  event: ClientEventEntity | null
  onOpenChange: (open: boolean) => void
  onEdit: (event: ClientEventEntity) => void
  onChanged: (ref: string, event: ClientEventEntity) => void
}) {
  const ref = event?.ref ?? ''
  // Always read again: money is decided on these figures.
  const overview = useClientEventsControllerOverview(ref, { query: { enabled: !!event, staleTime: 0 } })
  const trips = useTripsControllerList(eventBookingsView(ref), { query: { enabled: !!event, staleTime: 0 } })
  const validate = useClientEventsControllerValidate()
  const reopen = useClientEventsControllerReopen()
  const pending = validate.isPending || reopen.isPending

  if (!event) return null
  const status = statusOf(event)
  const figures = overview.data

  const run = async (action: typeof validate, done: (saved: ClientEventEntity) => string) => {
    try {
      const saved = await action.mutateAsync({ ref })
      toast.success(done(saved))
      onChanged(ref, saved)
      for (const queryKey of [
        getClientEventsControllerListQueryKey(),
        getClientEventsControllerOverviewQueryKey(ref),
        getTripsControllerListQueryKey(),
        getInvoicesControllerDefaultPeriodQueryKey(),
      ]) {
        void queryClient.invalidateQueries({ queryKey })
      }
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Error saving the event.'))
    }
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>
            {event.name} — {event.ref}
          </DialogTitle>
          <DialogDescription asChild>
            <div>
              <p>{event.client.name}</p>
              {event.places.map((place) => (
                <p key={place.id}>{placeLabel(place)}</p>
              ))}
            </div>
          </DialogDescription>
        </DialogHeader>

        <div className="grid min-h-0 flex-1 content-start gap-4 overflow-y-auto">
          {overview.isError ? (
            <p className="text-destructive text-sm">The figures of this event could not be loaded. Close and try again.</p>
          ) : !figures ? (
            <Spinner />
          ) : (
            <>
              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Figure label="Bookings" value={figures.bookings} />
                <Figure label="Ready to invoice" value={figures.billable} />
                <Figure label="Total net" value={`${figures.totalHT.toFixed(2)} €`} />
                <Figure label="Total gross" value={`${figures.totalTTC.toFixed(2)} €`} />
              </dl>
              {figures.unfinished > 0 && status !== 'UPCOMING' && (
                <p className="rounded-md border border-[#dfbd69] bg-[#fbf6e8] px-3 py-2 text-sm text-[#5a4510]">
                  {figures.unfinished} booking{figures.unfinished === 1 ? ' is' : 's are'} not completed: not in the total, and in
                  Invoicing only once completed or cancelled with a fee.
                </p>
              )}
            </>
          )}

          <TableCard>
            <Table className="min-w-0 max-md:[&_:is(th,td):is(:nth-child(2),:nth-child(3))]:hidden">
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Booking ref</TableHead>
                  <TableHead>Pax</TableHead>
                  <TableHead>Itinerary</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(trips.data ?? []).map((trip) => (
                  <TableRow key={trip.ref}>
                    <TableCell className="text-xs whitespace-nowrap">
                      <PickupTime trip={trip} />
                    </TableCell>
                    <TableCell className="text-xs whitespace-nowrap">
                      <a
                        href={`/bookings/${trip.ref}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-primary underline-offset-2 hover:underline"
                      >
                        {trip.ref}
                      </a>
                    </TableCell>
                    <TableCell className="text-xs">{trip.passengerName}</TableCell>
                    <TableCell className="text-muted-foreground text-xs whitespace-normal">
                      <Itinerary trip={trip} />
                    </TableCell>
                    <TableCell className="text-xs">
                      <StatusBadge trip={trip} />
                    </TableCell>
                    <TableCell className="text-xs whitespace-nowrap">{amountInfo(trip).main}</TableCell>
                  </TableRow>
                ))}
                {trips.data?.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="text-muted-foreground py-6 text-center text-sm">
                      No booking in this event yet.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableCard>
        </div>

        <DialogFooter className="items-center">
          {status === 'VALIDATED' ? (
            <>
              <p className="text-muted-foreground mr-auto text-sm">
                Validated on {formatDate(event.validatedAt!)}: its bookings are in Invoicing.
              </p>
              {figures?.invoiced === 0 && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={pending}
                  onClick={() => void run(reopen, () => `Event ${ref} reopened: its bookings are out of Invoicing.`)}
                >
                  {pending ? <Spinner /> : <RotateCcw className="size-4" />}
                  Reopen
                </Button>
              )}
              <Button asChild>
                <Link to="/invoicing">
                  Open Invoicing
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
            </>
          ) : (
            <>
              {status !== 'TO_VALIDATE' && (
                <p className="text-muted-foreground mr-auto text-sm">To validate the day after its last date.</p>
              )}
              <Button type="button" variant="outline" onClick={() => onEdit(event)}>
                <Pencil className="size-4" />
                Edit event
              </Button>
              {status === 'TO_VALIDATE' && (
                <Button
                  type="button"
                  disabled={pending || !figures}
                  onClick={() => void run(validate, () => `Event ${ref} validated: its bookings are now in Invoicing, under Pending.`)}
                >
                  {pending ? <Spinner /> : <ArrowRight className="size-4" />}
                  Validate for Invoicing
                </Button>
              )}
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function Figure({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="bg-card rounded-lg border px-3 py-2">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="text-lg font-semibold tabular-nums">{value}</dd>
    </div>
  )
}
