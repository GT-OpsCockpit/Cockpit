import { CalendarDays, ClipboardCheck, Pencil } from 'lucide-react'
import type { ClientEventEntity } from '@cockpit/shared/api'
import { EmptyState } from '@/components/empty-state'
import { MobileViewCell, MobileViewHead, RefButton } from '@/components/mobile-view'
import { TableCard } from '@/components/table-card'
import { TableSkeletonRows } from '@/components/table-skeleton-rows'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import { EVENT_STATUS_LABELS, placeDates, placeName, sortEvents, statusOf } from './event-display'

export function EventStatusBadge({ event }: { event: ClientEventEntity }) {
  const status = statusOf(event)
  return (
    <Badge
      variant={status === 'TO_VALIDATE' ? 'default' : 'outline'}
      className={cn(status === 'VALIDATED' && 'text-muted-foreground')}
    >
      {EVENT_STATUS_LABELS[status]}
    </Badge>
  )
}

/** The clients' events, the ones waiting to be validated on top. */
export function EventsTable({
  events,
  loading,
  onOverview,
  onEdit,
}: {
  events: ClientEventEntity[]
  loading: boolean
  onOverview: (event: ClientEventEntity) => void
  onEdit: (event: ClientEventEntity) => void
}) {
  return (
    <TableCard>
      <Table className="min-w-0 max-md:[&_:is(th,td):is(:nth-child(1),:nth-child(3),:nth-child(4),:nth-child(6))]:hidden">
        <TableHeader>
          <TableRow>
            <TableHead>Ref</TableHead>
            <TableHead>Event</TableHead>
            <TableHead>Client</TableHead>
            <TableHead>Places and dates</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Action</TableHead>
            <MobileViewHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading ? (
            <TableSkeletonRows columns={6} />
          ) : events.length === 0 ? (
            <TableRow>
              <TableCell colSpan={7} className="p-0 whitespace-normal">
                <EmptyState icon={CalendarDays} title="No events to display" description="Events created will appear here." />
              </TableCell>
            </TableRow>
          ) : (
            sortEvents(events).map((event) => (
              <TableRow key={event.ref}>
                <TableCell className="text-xs font-medium whitespace-nowrap">{event.ref}</TableCell>
                <TableCell className="text-xs whitespace-normal">
                  <RefButton onClick={() => onOverview(event)}>{event.name}</RefButton>
                  <div className="text-muted-foreground text-[10px] md:hidden">
                    {event.client.name}
                    {event.places.map((place) => (
                      <div key={place.id}>
                        {placeName(place)} · {placeDates(place)}
                      </div>
                    ))}
                  </div>
                </TableCell>
                <TableCell className="text-xs whitespace-normal">{event.client.name}</TableCell>
                <TableCell className="text-xs">
                  {event.places.map((place) => (
                    <div key={place.id} className="flex gap-2">
                      <span>{placeName(place)}</span>
                      <span className="text-muted-foreground tabular-nums">{placeDates(place)}</span>
                    </div>
                  ))}
                </TableCell>
                <TableCell>
                  <EventStatusBadge event={event} />
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  <div className="flex gap-1">
                    <Button variant="outline" size="sm" onClick={() => onOverview(event)}>
                      <ClipboardCheck className="size-3.5" />
                      Overview
                    </Button>
                    {!event.validatedAt && (
                      <Button variant="ghost" size="icon" title="Edit" aria-label={`Edit ${event.ref}`} onClick={() => onEdit(event)}>
                        <Pencil className="size-3.5" />
                      </Button>
                    )}
                  </div>
                </TableCell>
                <MobileViewCell label={`Overview of ${event.ref}`} onClick={() => onOverview(event)} />
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </TableCard>
  )
}
