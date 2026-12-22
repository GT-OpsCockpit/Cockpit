import { CalendarDays } from 'lucide-react'
import type { TripEntity } from '@cockpit/shared/api'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import { EmptyState } from '@/components/empty-state'
import { TableCard } from '@/components/table-card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Itinerary } from '../bookings/itinerary'
import { PickupTime } from '../bookings/pickup-time'
import { clientAccountLabel, customerTitle } from '../bookings/trip-display'
import { amountInfo } from '../invoicing/amount-info'

/** The bookings that can be ticked for a quote. One without a price is shown, but cannot be. */
export function QuotableTripsTable({
  trips,
  selectedRefs,
  onToggle,
  onSelect,
  hasActiveFilters,
  onResetFilters,
}: {
  trips: TripEntity[]
  selectedRefs: ReadonlySet<string>
  onToggle: (trip: TripEntity) => void
  onSelect: (trips: TripEntity[]) => void
  hasActiveFilters: boolean
  onResetFilters: () => void
}) {
  const priced = trips.filter((t) => t.priceEur != null)
  return (
    <TableCard>
      <Table className="min-w-0 md:table-fixed max-md:[&_:is(th,td):not(:nth-child(1),:nth-child(2),:nth-child(4),:last-child)]:hidden">
        <colgroup>
          <col className="max-md:hidden w-[4%]" />
          <col className="max-md:hidden w-[11%]" />
          <col className="max-md:hidden w-[12%]" />
          <col className="max-md:hidden w-[18%]" />
          <col className="max-md:hidden w-[27%]" />
          <col className="max-md:hidden w-[10%]" />
          <col className="max-md:hidden w-[18%]" />
        </colgroup>
        <TableHeader>
          <TableRow>
            <TableHead>
              <Checkbox
                aria-label="Select all bookings"
                disabled={priced.length === 0}
                checked={priced.length > 0 && priced.every((t) => selectedRefs.has(t.ref))}
                onCheckedChange={(checked) => onSelect(checked === true ? priced : [])}
              />
            </TableHead>
            <TableHead>Date</TableHead>
            <TableHead>Booking ref</TableHead>
            <TableHead>Customer</TableHead>
            <TableHead>Itinerary</TableHead>
            <TableHead>Vehicle</TableHead>
            <TableHead>Amount</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {trips.length === 0 ? (
            <TableRow>
              <TableCell colSpan={7} className="p-0 whitespace-normal">
                <EmptyState
                  icon={CalendarDays}
                  title="No booking to quote"
                  description="Bookings that are neither cancelled nor invoiced will appear here."
                  hasActiveFilters={hasActiveFilters}
                  onResetFilters={onResetFilters}
                />
              </TableCell>
            </TableRow>
          ) : (
            trips.map((trip) => {
              const account = clientAccountLabel(trip)
              const amount = amountInfo(trip)
              return (
                <TableRow key={trip.ref} data-state={selectedRefs.has(trip.ref) ? 'selected' : undefined}>
                  <TableCell>
                    <Checkbox
                      aria-label={`Select booking ${trip.ref}`}
                      disabled={trip.priceEur == null}
                      checked={selectedRefs.has(trip.ref)}
                      onCheckedChange={() => onToggle(trip)}
                    />
                  </TableCell>
                  <TableCell className="text-sm whitespace-nowrap">
                    <PickupTime trip={trip} />
                  </TableCell>
                  <TableCell className="text-sm font-medium">{trip.ref}</TableCell>
                  <TableCell className="text-sm whitespace-normal">
                    <div title={customerTitle(account)}>{account.primary}</div>
                    <div className="text-muted-foreground text-xs">
                      {trip.passengerName} · {trip.paxCount ?? '?'} pax
                    </div>
                    <div className="text-muted-foreground text-xs md:hidden">
                      <Itinerary trip={trip} />
                    </div>
                  </TableCell>
                  <TableCell className="text-muted-foreground text-sm">
                    <Itinerary trip={trip} truncate />
                  </TableCell>
                  <TableCell className="text-sm">{trip.vehicleType?.name ?? '—'}</TableCell>
                  <TableCell className="text-sm whitespace-normal">
                    {trip.priceEur == null ? (
                      <>
                        <Badge variant="destructive">No price</Badge>
                        <div className="text-muted-foreground text-xs">Set it on the booking first</div>
                      </>
                    ) : (
                      <>
                        <div>{amount.main}</div>
                        <div className="text-muted-foreground text-xs">{amount.rule}</div>
                      </>
                    )}
                  </TableCell>
                </TableRow>
              )
            })
          )}
        </TableBody>
      </Table>
    </TableCard>
  )
}
