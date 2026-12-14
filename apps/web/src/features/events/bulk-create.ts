import { DateTime } from 'luxon'
import { TripEntityService, type CreateTripDto } from '@cockpit/shared/api'
import { toCreateTripDto } from '../bookings/trip-form-mapping'
import type { TripFormValues } from '../bookings/trip-form-schema'

/** Every date from `startIso` to `endIso` inclusive (both `yyyy-MM-dd`). */
export function eachDateInRange(startIso: string, endIso: string): string[] {
  const dates: string[] = []
  let d = DateTime.fromISO(startIso)
  const end = DateTime.fromISO(endIso)
  while (d <= end) {
    dates.push(d.toISODate()!)
    d = d.plus({ days: 1 })
  }
  return dates
}

export interface BulkLeg {
  pickupLocation: string
  dropoffLocation: string
}

/**
 * Chaining rule (ported from events.html's bulkLegForIndex): day 1 uses the
 * New booking bar's typed PU/DO as-is. Every following day's PU = DO = day
 * 1's drop-off — the client is assumed to stay put at that same location.
 * The very last day is left with no drop-off (final destination not yet fixed).
 */
export function bulkLegForIndex(
  i: number,
  lastIndex: number,
  templatePu: string,
  templateDo: string,
): BulkLeg {
  if (i === 0) return { pickupLocation: templatePu, dropoffLocation: templateDo }
  if (i === lastIndex) return { pickupLocation: templateDo, dropoffLocation: '' }
  return { pickupLocation: templateDo, dropoffLocation: templateDo }
}

const MIN_ASD_HOURS = 2
const MAX_ASD_HOURS = 48
const DEFAULT_ASD_HOURS = 4

/**
 * A booking made from the Events page: the Bookings form's own payload, but
 * always unassigned — dispatched afterwards from the Ride list.
 */
export function buildEventTripDto(values: TripFormValues): CreateTripDto {
  return toCreateTripDto({ ...values, subContractor: false }, { dispatch: false })
}

/**
 * Builds one leg's create-trip payload — same field set as the plain
 * "Create" button (buildEventTripDto), with the date and PU/DO overridden per `leg`.
 *
 * The last leg's empty drop-off is only valid for an ASD (at disposal)
 * service — force it there rather than let the server reject it, keeping
 * whatever hours are already typed if it's a valid ASD value, else 4h.
 */
export function buildBulkTripDto(
  values: TripFormValues,
  dateStr: string,
  leg: BulkLeg,
  options: { isLastLeg: boolean; reference?: string; instructions?: string },
): CreateTripDto {
  const legValues: TripFormValues = {
    ...values,
    pickupDate: dateStr,
    pickupLocation: leg.pickupLocation,
    dropoffLocation: leg.dropoffLocation,
  }

  let service = legValues.service
  let hours = legValues.hours
  if (options.isLastLeg && !leg.dropoffLocation) {
    service = TripEntityService.ASD
    if (hours === undefined || hours < MIN_ASD_HOURS || hours > MAX_ASD_HOURS) {
      hours = DEFAULT_ASD_HOURS
    }
  }

  const instructionParts: string[] = []
  if (options.reference) instructionParts.push(`Ref: ${options.reference}`)
  if (options.instructions) instructionParts.push(options.instructions)
  else if (legValues.instructions) instructionParts.push(legValues.instructions)

  return buildEventTripDto({
    ...legValues,
    service,
    hours,
    instructions: instructionParts.join(' — '),
    // A meet & greet is for the arrival or departure leg only, booked on it.
    vipProviderId: '',
  })
}
