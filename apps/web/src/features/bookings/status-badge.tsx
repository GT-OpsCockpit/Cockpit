import { Send } from 'lucide-react'
import type { TripEntity } from '@cockpit/shared/api'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { usePermission } from '@/features/auth/use-permission'
import { STEP_ICONS } from './trip-step-icons'
import { StepTimeline } from './step-timeline'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { NO_STATUS_LABEL, currentStatus, isStatusAdvanceable, isStatusCompletable, isStatusHighlighted, isSubcontractEarlyStatus, nextSubcontractLabel, statusLabel, type TripStatus } from './trip-status'

// Pill-outline (tinted background + border and text in the status colour), on
// theme tokens rather than raw Tailwind palette classes.
const HIGHLIGHTED_COLORS: Record<string, string> = {
  TRANSMITTED: 'border-success/40 bg-success/10 text-success',
  RECEIVED: 'border-primary/40 bg-primary/10 text-primary',
  ACCEPTED: 'border-border bg-muted text-muted-foreground',
  DROPPED: 'border-success/40 bg-success/10 text-success',
  CANCELLED: 'border-destructive/40 bg-destructive/10 text-destructive',
  DECLINED: 'border-destructive/40 bg-destructive/10 text-destructive',
  UPDATE_PENDING: 'border-destructive/40 bg-destructive/10 text-destructive',
}

// A sub-contracted booking the partner confirmed reads in blue, apart from the
// grey "Confirmed" of a booking run by our own drivers. No blue token in the
// theme, hence the palette classes.
const PARTNER_CONFIRMED_COLOR = 'border-blue-500/40 bg-blue-500/10 text-blue-600 dark:text-blue-400'

const PLAIN_COLORS: Record<string, string> = {
  ENROUTE: 'text-warning',
  ARRIVED: 'text-foreground',
  ONBOARD: 'text-foreground',
}

function StatusIcon({ status }: { status: NonNullable<TripStatus> }) {
  const Icon = STEP_ICONS[status]
  return <Icon aria-hidden="true" />
}

/** Mirrors the legacy's statusBadgeAndRowClass() badge half — pill-outline badge for highlighted steps, plain colored text otherwise. */
/**
 * The status, with the trip's step-by-step progress and times on hover — a
 * pointer that hovers only (mouse, trackpad): on a phone the booking page
 * shows the same timeline.
 */
export function StatusBadge({ trip, onAdvance }: { trip: TripEntity; onAdvance?: (trip: TripEntity) => void }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="inline-flex">
          <StatusBadgeInner trip={trip} onAdvance={onAdvance} />
        </span>
      </TooltipTrigger>
      <TooltipContent side="left" className="bg-popover text-popover-foreground w-64 border p-3 shadow-md [&>svg]:hidden">
        <p className="mb-2 text-xs font-semibold">{trip.ref} · progress</p>
        <StepTimeline trip={trip} />
      </TooltipContent>
    </Tooltip>
  )
}

function StatusBadgeInner({ trip, onAdvance }: { trip: TripEntity; onAdvance?: (trip: TripEntity) => void }) {
  const canComplete = usePermission('trip:complete-subcontract')
  const status = currentStatus(trip)
  const completable = canComplete && isStatusCompletable(trip)
  const clickable = onAdvance && (completable || isStatusAdvanceable(trip))
  const clickProps = clickable
    ? {
        title: completable
          ? 'Click to end this trip'
          : isSubcontractEarlyStatus(trip)
            ? `Click to mark this trip ${nextSubcontractLabel(trip)}`
            : 'Click to validate the next step',
        onClick: () => onAdvance(trip),
      }
    : undefined

  if (!status) {
    const noStatus = (
      <>
        <Send aria-hidden="true" />
        {NO_STATUS_LABEL}
      </>
    )
    return clickable ? (
      <Badge asChild className="border-destructive/40 bg-destructive/10 text-destructive cursor-pointer">
        <button type="button" {...clickProps}>
          {noStatus}
        </button>
      </Badge>
    ) : (
      <Badge className="border-destructive/40 bg-destructive/10 text-destructive">{noStatus}</Badge>
    )
  }

  const label = statusLabel(status)
  const badgeColor =
    status === 'ACCEPTED' && trip.subContractor ? PARTNER_CONFIRMED_COLOR : HIGHLIGHTED_COLORS[status]
  if (isStatusHighlighted(status)) {
    if (clickable) {
      return (
        <Badge asChild className={cn(badgeColor, 'cursor-pointer')}>
          <button type="button" {...clickProps}>
            <StatusIcon status={status} />
            {label}
          </button>
        </Badge>
      )
    }
    return (
      <Badge className={cn(badgeColor)}>
        <StatusIcon status={status} />
        {label}
      </Badge>
    )
  }

  const plainClass = cn('inline-flex items-center gap-1 text-xs font-semibold [&>svg]:size-3', PLAIN_COLORS[status])
  if (clickable) {
    return (
      <button type="button" className={cn(plainClass, 'cursor-pointer')} {...clickProps}>
        <StatusIcon status={status} />
        {label}
      </button>
    )
  }
  return (
    <span className={plainClass}>
      <StatusIcon status={status} />
      {label}
    </span>
  )
}
