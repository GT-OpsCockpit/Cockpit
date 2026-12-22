import { Fragment, type ReactNode } from 'react'
import { Calendar, Check, Eye } from 'lucide-react'
import type { TripEntity } from '@cockpit/shared/api'
import { cn } from '@/lib/utils'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { TableCard } from '@/components/table-card'
import { TableSkeletonRows } from '@/components/table-skeleton-rows'
import { EmptyState } from '@/components/empty-state'
import { StickerBadge } from '@/components/sticker-badge'
import { StatusBadge } from './status-badge'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import {
  cancellationFeeLabel,
  clientAccountLabel,
  fleetVehicleLabel,
  pocTooltipLabel,
  shortDriverName,
  tripDriverName,
  urgencyRowClass,
  customerTitle,
  dayBreakLabel,
} from './trip-display'
import { Itinerary } from './itinerary'
import { PickupTime } from './pickup-time'
import { TripActionsCell } from './trip-actions-cell'

interface BookingsTableProps {
  trips: TripEntity[]
  variant: 'local' | 'farmout'
  /** First (uncached) load of the trips query — shows skeleton rows instead of the empty-state line. */
  loading?: boolean
  onEdit: (trip: TripEntity) => void
  onCancel: (trip: TripEntity) => void
  onDispatch: (trip: TripEntity) => void
  onAdvance: (trip: TripEntity) => void
  onNameboard: (trip: TripEntity) => void
  /** Click on the Reg Nbr / Driver cell of a Local row: opens the quick assign popup. */
  onAssign?: (trip: TripEntity) => void
  /** Whether the caller's filters are away from their defaults — switches the empty state to the "no results" variant with a reset action. */
  hasActiveFilters?: boolean
  onResetFilters?: () => void
}

export function BookingsTable({
  trips,
  variant,
  loading = false,
  onEdit,
  onCancel,
  onDispatch,
  onAdvance,
  onNameboard,
  onAssign,
  hasActiveFilters,
  onResetFilters,
}: BookingsTableProps) {
  const isLocal = variant === 'local'
  const colSpan = 11

  return (
    <TableCard>
      <Table className="min-w-0 md:table-fixed">
        <colgroup>
          <col className="md:w-[9%]" />
          <col className="hidden md:table-column md:w-[8%]" />
          <col className="md:w-[11%]" />
          <col className="md:w-[35%]" />
          <col className="hidden md:table-column md:w-[6%]" />
          <col className="hidden md:table-column md:w-[5%]" />
          <col className="hidden md:table-column md:w-[4%]" />
          <col className="hidden md:table-column md:w-[6%]" />
          <col className="hidden md:table-column md:w-[10%]" />
          <col className="hidden md:table-column md:w-[6%]" />
          <col className="w-12" />
        </colgroup>
        <TableHeader>
          <TableRow>
            <TableHead>Pickup</TableHead>
            <TableHead className="hidden md:table-cell">REF</TableHead>
            <TableHead>Cust / Pax</TableHead>
            <TableHead>Itinerary</TableHead>
            <TableHead className="hidden md:table-cell">Vehicle</TableHead>
            <TableHead className="hidden md:table-cell">Reg Nbr</TableHead>
            <TableHead className="hidden md:table-cell">Sub-C</TableHead>
            <TableHead className="hidden md:table-cell">Driver</TableHead>
            <TableHead className="hidden md:table-cell">Status</TableHead>
            <TableHead className="hidden md:table-cell">Action</TableHead>
            <TableHead className="w-12" aria-label="View" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading ? (
            <TableSkeletonRows columns={colSpan} />
          ) : trips.length === 0 ? (
            <TableRow>
              <TableCell colSpan={colSpan} className="p-0 whitespace-normal">
                <EmptyState
                  icon={Calendar}
                  title="No bookings to display"
                  description="Bookings created will appear here."
                  hasActiveFilters={hasActiveFilters}
                  onResetFilters={onResetFilters}
                />
              </TableCell>
            </TableRow>
          ) : (
            trips.map((trip, i) => {
              const dayBreak = dayBreakLabel(trips[i - 1], trip)
              const account = clientAccountLabel(trip)
              const driverName = tripDriverName(trip)
              const rowClass =
                trip.assignmentCancelled || (trip.subContractor && trip.partnerDeclinedAt)
                  ? 'bg-destructive/10'
                  : urgencyRowClass(trip)
              return (
                <Fragment key={trip.ref}>
                  {dayBreak && <DayBreakRow label={dayBreak} colSpan={colSpan} />}
                <TableRow className={cn(rowClass)}>
                  <TableCell className="whitespace-nowrap text-xs">
                    <PickupTime trip={trip} withEstimatedEnd />
                    <div className="mt-0.5 text-[10px] md:hidden">
                      <ClientTrackLink tripRef={trip.ref} />
                    </div>
                  </TableCell>
                  <TableCell className="hidden text-xs font-medium md:table-cell">
                    <ClientTrackLink tripRef={trip.ref} />
                  </TableCell>
                  <TableCell className="text-xs">
                    <div className="max-w-[14rem] truncate" title={customerTitle(account)}>
                      {account.primary}
                      {account.secondary && (
                        <span className="text-muted-foreground text-[10px]"> ({account.secondary})</span>
                      )}
                    </div>
                    <PassengerLine trip={trip} />
                  </TableCell>
                  <TableCell className="text-muted-foreground text-xs whitespace-normal"><Itinerary trip={trip} />
                    <div className="text-[10px] md:hidden">{`${trip.vehicleType?.name ?? '—'} · ${trip.paxCount ?? '?'} pax`}</div>
                    <div className="mt-1 md:hidden">
                      <StatusBadge trip={trip} onAdvance={onAdvance} />
                    </div>
                  </TableCell>
                  <TableCell className="hidden text-xs md:table-cell">
                    {trip.vehicleType?.name ?? '—'}
                    <br />
                    <span className="text-muted-foreground text-[9.5px]">{trip.paxCount ?? '?'} pax</span>
                  </TableCell>
                  <TableCell className="hidden text-xs whitespace-nowrap md:table-cell">
                    {isLocal ? (
                      <AssignCell trip={trip} onAssign={onAssign}>
                        {fleetVehicleLabel(trip)}
                      </AssignCell>
                    ) : (
                      '—'
                    )}
                  </TableCell>
                  <TableCell className="hidden text-center text-xs md:table-cell">
                    {trip.subContractor ? <Check className="mx-auto size-3.5" aria-label="Sub-contracted" /> : '—'}
                  </TableCell>
                  <TableCell className="hidden text-xs whitespace-nowrap md:table-cell">
                    <AssignCell trip={trip} onAssign={onAssign}>
                      {isLocal ? shortDriverName(driverName) : (driverName ?? '—')}
                    </AssignCell>
                  </TableCell>
                  <TableCell className="hidden text-xs md:table-cell">
                    <StatusBadge trip={trip} onAdvance={onAdvance} />
                    {trip.cancellationFee && trip.cancellationFee !== 'FREE' && (
                      <div className="text-muted-foreground text-[9.5px]">
                        Fee: {cancellationFeeLabel(trip.cancellationFee)}
                      </div>
                    )}
                  </TableCell>
                  <TripActionsCell
                    trip={trip}
                    onEdit={onEdit}
                    onCancel={onCancel}
                    onDispatch={onDispatch}
                    onNameboard={onNameboard}
                    onAssign={onAssign}
                    cellClassName="hidden md:table-cell"
                  />
                  <TableCell className="px-1 text-center">
                    <a
                      href={`/bookings/${trip.ref}`}
                      target="_blank"
                      rel="noreferrer"
                      title={`View ${trip.ref}`}
                      aria-label={`View ${trip.ref}`}
                      className="text-primary hover:bg-accent inline-flex size-9 items-center justify-center rounded-md"
                    >
                      <Eye className="size-4" />
                    </a>
                  </TableCell>
                </TableRow>
                </Fragment>
              )
            })
          )}
        </TableBody>
      </Table>
    </TableCard>
  )
}

/**
 * The passenger's name, carrying the POC on hover when the two differ.
 *
 * A shadcn Tooltip rather than a native `title`: the browser's own delay is
 * around a second, which is too long for the one thing a dispatcher reaches
 * for when a pickup is going wrong.
 */
function PassengerLine({ trip }: { trip: TripEntity }) {
  const poc = pocTooltipLabel(trip)
  const name = (
    <div className="text-muted-foreground flex max-w-[14rem] items-center gap-1 text-[10px]">
      <span className="truncate">{trip.passengerName}</span>
      {trip.sticker && <StickerBadge sticker={trip.sticker} />}
    </div>
  )
  if (!poc) return name

  return (
    <Tooltip>
      <TooltipTrigger asChild>{name}</TooltipTrigger>
      <TooltipContent>{poc}</TooltipContent>
    </Tooltip>
  )
}

/** A Reg Nbr / Driver value that opens the quick assign popup — a plain text when the board gives no handler. */
function AssignCell({
  trip,
  onAssign,
  children,
}: {
  trip: TripEntity
  onAssign?: (trip: TripEntity) => void
  children: ReactNode
}) {
  if (!onAssign) return <>{children}</>
  return (
    <button
      type="button"
      className="hover:text-primary -mx-1 cursor-pointer rounded px-1 text-left underline-offset-2 hover:underline"
      title={`Assign ${trip.ref}`}
      onClick={() => onAssign(trip)}
    >
      {children}
    </button>
  )
}

/**
 * The ref opens the client tracking page in a new tab (the eye button opens
 * the booking page) — see docs/feature-requests/ref-opens-client-tracking.md.
 */
function ClientTrackLink({ tripRef }: { tripRef: string }) {
  return (
    <a
      href={`/bookings/${tripRef}/track`}
      target="_blank"
      rel="noreferrer"
      title={`Open the client tracking page of ${tripRef}`}
      className="text-primary underline-offset-2 hover:underline"
    >
      {tripRef}
    </a>
  )
}

/**
 * Between two days: a gold line carrying the next day's date in its centre
 * (docs/feature-requests/upcoming-day-separators.md).
 */
function DayBreakRow({ label, colSpan }: { label: string; colSpan: number }) {
  return (
    <TableRow className="hover:bg-transparent">
      <TableCell colSpan={colSpan} className="p-0">
        <div
          role="separator"
          aria-label={label}
          className="flex items-center gap-3 px-2.5 py-2 before:h-0.5 before:flex-1 before:rounded-full before:bg-[#dfbd69] after:h-0.5 after:flex-1 after:rounded-full after:bg-[#dfbd69]"
        >
          <span className="text-xs font-bold tracking-wide whitespace-nowrap text-[#7a6224] uppercase">{label}</span>
        </div>
      </TableCell>
    </TableRow>
  )
}
