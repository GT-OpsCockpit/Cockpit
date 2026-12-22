import { Check, Pencil, ReceiptText, X } from 'lucide-react'
import { billedAmount, extrasTotal, invoiceAmounts, isOutsideFrance, isVatExempt } from '@cockpit/shared'
import type { TripEntity } from '@cockpit/shared/api'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { TableCard } from '@/components/table-card'
import { EmptyState } from '@/components/empty-state'
import { DispatchButton } from '../bookings/trip-actions-cell'
import { StatusBadge } from '../bookings/status-badge'
import { clientAccountLabel } from '../bookings/trip-display'
import { Itinerary } from '../bookings/itinerary'
import { PickupTime } from '../bookings/pickup-time'
import { MobileBookingLinkCell, MobileViewHead } from '@/components/mobile-view'

/**
 * Billing-oriented columns, deliberately not the generic Bookings table —
 * mirrors the legacy's renderPendingTable/buildPendingRowHtml (invoicing.html:332-372).
 */
/** What a booking will be invoiced at, with the VAT rule it follows (hourly rate × hours for an ASD). */
function amountInfo(trip: TripEntity): { main: string; rule: string } {
  const amount = billedAmount({ rate: trip.priceEur != null ? Number(trip.priceEur) : null, hours: trip.hours, service: trip.service })
  if (amount == null) return { main: '–', rule: '' }
  const exempt = isVatExempt(trip)
  const { net, gross } = invoiceAmounts(amount, { noVat: exempt, priceExVat: trip.priceExVat })
  // The VIP Meet & Greet is billed on its own line, with its own VAT.
  const vipRate = Number(trip.vipVatRate ?? 0)
  const vip = trip.vipPriceEur
    ? invoiceAmounts(Number(trip.vipPriceEur), { noVat: vipRate === 0, priceExVat: !trip.vipPriceIncVat }, vipRate)
    : null
  const vipNote = vip ? ` · + VIP M&G ${vip.gross.toFixed(2)} € gross (own line)` : ''
  const count = trip.extras.length
  const extrasNote = count ? ` · + ${count} extra${count === 1 ? '' : 's'} ${extrasTotal(trip.extras).gross.toFixed(2)} € gross (own line${count === 1 ? '' : 's'})` : ''
  if (exempt) {
    return {
      main: `${gross.toFixed(2)} €`,
      rule: `${isOutsideFrance(trip.countryCode) ? 'No VAT (outside France)' : 'No VAT'}${vipNote}${extrasNote}`,
    }
  }
  return {
    main: `${net.toFixed(2)} € net`,
    rule: `${gross.toFixed(2)} € gross · ${trip.priceExVat ? 'entered excl. VAT' : 'entered incl. VAT'}${vipNote}${extrasNote}`,
  }
}

export function PendingTripsTable({
  trips,
  onEdit,
  onCancel,
  onDispatch,
  onAdvance,
  selectedRefs,
  onToggle,
  onToggleAll,
  hasActiveFilters,
  onResetFilters,
}: {
  trips: TripEntity[]
  onEdit: (trip: TripEntity) => void
  onCancel: (trip: TripEntity) => void
  onDispatch: (trip: TripEntity) => void
  onAdvance: (trip: TripEntity) => void
  /** Refs of the trips ticked for the next invoice. */
  selectedRefs: ReadonlySet<string>
  onToggle: (trip: TripEntity) => void
  onToggleAll: (checked: boolean) => void
  hasActiveFilters?: boolean
  onResetFilters?: () => void
}) {
  return (
    <TableCard>
      <Table className="min-w-0 md:table-fixed max-md:[&_:is(th,td):not(:nth-child(1),:nth-child(2),:nth-child(5),:last-child)]:hidden">
        <colgroup>
          <col className="max-md:hidden w-[3%]" />
          <col className="max-md:hidden w-[8%]" />
          <col className="max-md:hidden w-[8%]" />
          <col className="max-md:hidden w-[12%]" />
          <col className="max-md:hidden w-[18%]" />
          <col className="max-md:hidden w-[7%]" />
          <col className="max-md:hidden w-[6%]" />
          <col className="max-md:hidden w-[5%]" />
          <col className="max-md:hidden w-[11%]" />
          <col className="max-md:hidden w-[14%]" />
          <col className="max-md:hidden w-[8%]" />
        </colgroup>
        <TableHeader>
          <TableRow>
            <TableHead>
              <Checkbox
                aria-label="Select all trips"
                disabled={trips.length === 0}
                checked={trips.length > 0 && trips.every((t) => selectedRefs.has(t.ref))}
                onCheckedChange={(checked) => onToggleAll(checked === true)}
              />
            </TableHead>
            <TableHead>Date</TableHead>
            <TableHead>Booking ref</TableHead>
            <TableHead>Cust / Pax</TableHead>
            <TableHead>Itinerary</TableHead>
            <TableHead>Vehicle</TableHead>
            <TableHead>Ref/PO</TableHead>
            <TableHead className="text-center">Event</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Amount</TableHead>
            <TableHead>Action</TableHead>
          <MobileViewHead />
</TableRow>
        </TableHeader>
        <TableBody>
          {trips.length === 0 ? (
            <TableRow>
              <TableCell colSpan={11} className="p-0 whitespace-normal">
                <EmptyState
                  icon={ReceiptText}
                  title="No trips to display for this period"
                  description="Trips pending invoicing for this period will appear here."
                  hasActiveFilters={hasActiveFilters}
                  onResetFilters={onResetFilters}
                />
              </TableCell>
            </TableRow>
          ) : (
            trips.map((trip) => {
              const account = clientAccountLabel(trip)
              const isEvent = trip.client.clientType === 'EVENT'
              return (
                <TableRow key={trip.ref} data-state={selectedRefs.has(trip.ref) ? 'selected' : undefined}>
                  <TableCell>
                    <Checkbox
                      aria-label={`Select trip ${trip.ref}`}
                      checked={selectedRefs.has(trip.ref)}
                      onCheckedChange={() => onToggle(trip)}
                    />
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs">
                    <PickupTime trip={trip} />
                    <div className="text-muted-foreground mt-0.5 text-[10px] md:hidden">{trip.ref}</div>
                  </TableCell>
                  <TableCell className="text-xs font-medium">{trip.ref}</TableCell>
                  <TableCell className="text-xs">
                    <div
                      className="max-w-[14rem] truncate"
                      title={[account.primary, account.secondary && `(${account.secondary})`].filter(Boolean).join(' ')}
                    >
                      {account.primary}
                      {account.secondary && <span className="text-muted-foreground text-[10px]"> ({account.secondary})</span>}
                    </div>
                    <div className="text-muted-foreground max-w-[14rem] truncate text-[10px]" title={trip.passengerName}>
                      {trip.passengerName}
                    </div>
                  </TableCell>
                  <TableCell className="text-muted-foreground text-xs"><Itinerary trip={trip} truncate /></TableCell>
                  <TableCell className="text-xs">{trip.vehicleType?.name ?? '—'}</TableCell>
                  <TableCell className="text-xs">{trip.client.refPoOther || '–'}</TableCell>
                  <TableCell className="text-center text-xs">
                    {isEvent ? <Check className="mx-auto size-3.5" aria-label="Event" /> : '–'}
                  </TableCell>
                  <TableCell className="text-xs">
                    <StatusBadge trip={trip} onAdvance={onAdvance} />
                  </TableCell>
                  <TableCell className="text-xs">
                    <div>{amountInfo(trip).main}</div>
                    <div className="text-muted-foreground text-[8px] leading-tight whitespace-normal">{amountInfo(trip).rule}</div>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <div className="-ml-1 flex items-center gap-0.5">
                      <Button variant="ghost" size="icon-xs" title="Edit" onClick={() => onEdit(trip)}>
                        <Pencil className="size-3.5" />
                      </Button>
                      <DispatchButton trip={trip} isLocal onDispatch={onDispatch} onEdit={onEdit} />
                      <Button variant="ghost" size="icon-xs" title="Cancel" onClick={() => onCancel(trip)}>
                        <X className="size-3.5" />
                      </Button>
                    </div>
                  </TableCell>
                <MobileBookingLinkCell bookingRef={trip.ref} />
</TableRow>
              )
            })
          )}
        </TableBody>
      </Table>
    </TableCard>
  )
}
