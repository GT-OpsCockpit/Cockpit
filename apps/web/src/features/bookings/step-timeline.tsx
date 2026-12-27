import { DateTime } from 'luxon'
import { Check } from 'lucide-react'
import type { TripEntity } from '@cockpit/shared/api'
import { DRIVER_STEP_ORDER } from '@cockpit/shared'
import { cn } from '@/lib/utils'
import { STEP_ICONS } from './trip-step-icons'
import { STEP_LABELS, STEP_ORDER } from './trip-status'
import { PARIS_ZONE } from './trip-display'

export interface StepTime {
  step: (typeof STEP_ORDER)[number]
  label: string
  /** "08:12" in the trip's local time — with the day when it isn't the pickup day. */
  local: string | null
  /** Paris time, only when it differs from the local one. */
  paris: string | null
  /**
   * For a driver step reached: a map link to where it was validated, or 'none'
   * ("No GPS"). Null for the dispatcher's steps and those not reached.
   */
  gps: string | null
}

const DRIVER_STEPS: readonly string[] = DRIVER_STEP_ORDER

function mapLink(lat: number, lng: number): string {
  return `https://www.google.com/maps?q=${lat},${lng}`
}

/**
 * Every step of the trip, in order, with the time the driver (or the
 * dispatcher) validated it — the same local-time + Paris convention as the
 * Pickup column. Steps not reached yet carry no time.
 */
export function stepTimes(trip: Pick<TripEntity, 'steps' | 'timezone' | 'pickupAt'>): StepTime[] {
  const zone = trip.timezone ?? 'utc'
  const pickupDay = DateTime.fromISO(trip.pickupAt, { zone }).toISODate()
  return STEP_ORDER.map((step) => {
    const found = trip.steps.find((s) => s.step === step)
    if (!found) return { step, label: STEP_LABELS[step], local: null, paris: null, gps: null }
    const local = DateTime.fromISO(found.occurredAt, { zone })
    const paris = local.setZone(PARIS_ZONE)
    const localText = local.toISODate() === pickupDay ? local.toFormat('HH:mm') : local.toFormat('dd/MM HH:mm')
    return {
      step,
      label: STEP_LABELS[step],
      local: localText,
      paris: paris.toFormat('HH:mm') === local.toFormat('HH:mm') ? null : paris.toFormat('HH:mm'),
      gps: !DRIVER_STEPS.includes(step)
        ? null
        : found.lat != null && found.lng != null
          ? mapLink(found.lat, found.lng)
          : 'none',
    }
  })
}

/** The step-by-step progress of a trip, with times — in the status hover card and on the booking page. */
export function StepTimeline({
  trip,
  className,
}: {
  trip: Pick<TripEntity, 'steps' | 'timezone' | 'pickupAt'>
  className?: string
}) {
  return (
    <ol className={cn('grid gap-1.5', className)}>
      {stepTimes(trip).map(({ step, label, local, paris, gps }) => {
        const Icon = STEP_ICONS[step]
        const done = local !== null
        return (
          <li key={step} className="flex items-center gap-2.5 text-xs">
            <span
              className={cn(
                'flex size-5 shrink-0 items-center justify-center rounded-full [&>svg]:size-3',
                done ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground',
              )}
            >
              {done ? <Check aria-hidden="true" /> : Icon ? <Icon aria-hidden="true" /> : null}
            </span>
            <span className={cn('flex-1', done ? 'font-medium' : 'text-muted-foreground')}>{label}</span>
            <span className={cn('tabular-nums whitespace-nowrap', done ? '' : 'text-muted-foreground')}>
              {done ? `${local} LT` : '—'}
              {paris && <span className="text-muted-foreground"> · {paris} Paris</span>}
            </span>
            <span className="w-14 shrink-0 text-right">
              {gps === 'none' ? (
                <span className="text-muted-foreground text-[11px]">No GPS</span>
              ) : gps ? (
                <a href={gps} target="_blank" rel="noreferrer" aria-label={`${label} on the map`} title="Show on map">
                  🗺️
                </a>
              ) : null}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
