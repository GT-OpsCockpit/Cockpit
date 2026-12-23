import { DateTime } from 'luxon'
import { asdTotal, isLocalTrip, marginPercent, partnerTotal, payoutsOf, type ExtraInput } from '@cockpit/shared'
import { nameboardApplies, nameboardRequired } from './nameboard-rules'
import { TripEntityService } from '@cockpit/shared/api'
import type { TripEntity } from '@cockpit/shared/api'
import { isBeforeArrival } from '@cockpit/shared'
import { PARIS_ZONE } from './trip-display'

/**
 * Everything the booking form derives from what the dispatcher has typed so
 * far — which fields apply, which are locked, and the live hints under the
 * price fields.
 *
 * Extracted from TripFormFields so these can be asserted as plain values
 * rather than by rendering a 1000-line form with four live pickers behind it.
 * The component keeps the queries and the markup; this decides.
 */

/** The subset of the form the rules below read — the fields TripFormFields watches. */
export interface TripFormRulesInput {
  service: TripEntityService
  countryCode: string
  area: string
  // Optional exactly where TripFormValues leaves them optional — the form
  // hands these over mid-typing, half-filled.
  pickupLocation?: string | null
  dropoffLocation?: string | null
  pickupIata?: string | null
  dropoffIata?: string | null
  pickupIsAirport?: boolean
  dropoffIsAirport?: boolean
  pickupIsTrainStation?: boolean
  flightNumber?: string | null
  tailNbr?: string | null
  pickupDate?: string | null
  pickupTime?: string | null
  pickupTimezone?: string | null
  priceEur?: number | null
  /** The retail price is entered excluding VAT (false on an older, VAT-included booking). */
  priceExVat?: boolean | null
  noVat?: boolean | null
  partnerRateEur?: number | null
  partnerRateIncVat?: boolean | null
  hours?: number | null
  /** The validated extras, with their partner payouts. */
  extras?: ExtraInput[]
}

export interface TripFormRules {
  /** Reg Nbr only applies to a local booking served by our own fleet. */
  regNbrApplies: boolean
  /** The on-site contact fields are frozen once the driver is on site. */
  pocLocked: boolean
  /** The pickup time restated in Paris, for a Paris-based dispatcher. */
  parisHint: string
  /** The drop-off is shown for every service, but only mandatory outside an at-disposal booking. */
  dropoffRequired: boolean
  /** The flight block shows as soon as either end is known to be an airport. */
  showAirportInfo: boolean
  /** The train block shows as soon as the pickup is known to be a train station. */
  showTrainInfo: boolean
  /** A sign only makes sense for a meet-and-greet pickup — an airport or a
   * train station — so the Nameboard field stays locked otherwise, rather
   * than inviting a name/file that has nowhere to be held up. */
  nameboardApplies: boolean
  /** The nameboard must be filled in to save: an airport / train station pickup, not a private flight. */
  nameboardRequired: boolean
  /**
   * A flight number was entered, so this is a commercial arrival — FBO and
   * Tail nbr belong to private aviation and are locked out.
   */
  commercialFlight: boolean
  /** A tail number is being typed and isn't a whole one yet (they are five characters). */
  tailNbrIncomplete: boolean
  /** Grand total under an ASD hourly rate — undefined when not computable. */
  retailAsdTotal?: string
  partnerAsdTotal?: string
  /** The partner's rate plus the payouts of the extras — undefined without any. */
  partnerPayoutTotal?: string
  /** Booking margin, shown beside the Partner rate as in the legacy. */
  marginHint?: string
}

const NO_PARIS_TIME = 'Eq. 🕐 Paris'

/** "Total net: 250.00 € × 4 h = 1000.00 €" — the hourly rate, the hours, and what they come to. */
function formatTotal(rate: number | null | undefined, hours: number | null | undefined, total: number | null): string | undefined {
  return total === null || rate == null || hours == null
    ? undefined
    : `Total net: ${rate.toFixed(2)} € × ${hours} h = ${total.toFixed(2)} €`
}

/**
 * Lets a Paris-based dispatcher read the pickup time without doing the
 * timezone math themselves — always shown in Paris regardless of the trip's
 * own timezone, the conversion can shift the day either way.
 */
function parisHintFor(values: TripFormRulesInput): string {
  const { pickupTimezone, pickupDate, pickupTime } = values
  if (!pickupTimezone || !pickupDate || !pickupTime) return NO_PARIS_TIME
  const local = DateTime.fromISO(`${pickupDate}T${pickupTime}`, { zone: pickupTimezone })
  if (!local.isValid) return NO_PARIS_TIME
  const paris = local.setZone(PARIS_ZONE)
  return `${NO_PARIS_TIME} : ${paris.toFormat('HH:mm')} (${paris.toFormat('dd/MM')})`
}

/**
 * Whether a saved booking already holds something only the flight block can
 * show — the evidence that survives a reload, unlike the geocode's own flags.
 */
function carriesFlightInfo(trip?: TripEntity | null): boolean {
  if (!trip) return false
  return (
    !!trip.flightNumber?.trim() ||
    trip.bufferTime != null ||
    !!trip.fboAddress?.trim() ||
    !!trip.tailNbr?.trim() ||
    !!trip.nameboard?.trim()
  )
}

/** Same "what it carries says it" reasoning as carriesFlightInfo, for the train block. */
function carriesTrainInfo(trip?: TripEntity | null): boolean {
  if (!trip) return false
  return !!trip.trainNumber?.trim() || !!trip.trainObservation?.trim()
}

export function tripFormRules(values: TripFormRulesInput, trip?: TripEntity | null): TripFormRules {
  const { service, countryCode, priceEur, priceExVat, noVat, partnerRateEur, partnerRateIncVat, hours, extras } = values

  // The margin and the ASD totals are restored from the legacy
  // (updateMarginHint / updateAsdTotalHints); the formulas live in
  // @cockpit/shared rather than behind an endpoint because both are live hints
  // recomputed as the dispatcher types — a round trip per keystroke would be
  // the wrong trade.
  const margin = marginPercent({ priceEur, partnerRateEur, noVat, priceExVat, partnerRateIncVat, hours, service, extras })
  const payouts = payoutsOf(extras).length
  const partnerWithPayouts = partnerTotal({ rate: partnerRateEur, hours, service, incVat: partnerRateIncVat, extras })

  return {
    regNbrApplies: isLocalTrip({
      area: values.area,
      countryCode,
      pickupLocation: values.pickupLocation,
      dropoffLocation: values.dropoffLocation,
    }),
    // The server refuses a POC change past "In position" (isBeforeArrival,
    // common.js:2391) — this just says so before the user types.
    pocLocked: !!trip && !isBeforeArrival(trip),
    parisHint: parisHintFor(values),
    // The schema mirrors this (trip-form-schema.ts's superRefine).
    dropoffRequired: service !== TripEntityService.ASD,
    // Not gated on the IATA code alone: geocoding recognises an airport more
    // often than it can name one, and an airport pickup whose code came back
    // empty then had nowhere to enter its flight number. The legacy opened the
    // popup on "is an airport" (common.js:1406).
    // …and not on the live flags alone either: `pickupIsAirport` comes off the
    // geocode call and is gone the moment the dialog is reopened on a saved
    // booking, which then fell back on the IATA code — so an airport booking
    // the geocoder could not name a code for hid its own flight number, FBO
    // address and nameboard as soon as it was saved. What it carries says it.
    showAirportInfo:
      !!values.pickupIata ||
      !!values.dropoffIata ||
      !!values.pickupIsAirport ||
      !!values.dropoffIsAirport ||
      carriesFlightInfo(trip),
    showTrainInfo: !!values.pickupIsTrainStation || carriesTrainInfo(trip),
    // Same "what it carries says it" reasoning as showAirportInfo above, for
    // the one signal that does persist across a reopen: the IATA code. The
    // live isTrainStation flag has no such persisted equivalent (no code to
    // fall back on), so a saved trip instead falls back on tripToFormValues'
    // own text-pattern check on the pickup address.
    nameboardApplies: nameboardApplies(values),
    // Mandatory for an airport or train station pickup — not for a private jet.
    nameboardRequired: nameboardRequired(values),
    // A flight number is only ever a commercial one — private aviation has
    // none to look up — and the handling agent and tail number only describe
    // the private case. The legacy locked them out rather than leaving them
    // editable but meaningless (applyCommercialFlightLock, common.js:1658).
    commercialFlight: !!values.flightNumber?.trim(),
    // Flagged, not refused: the legacy highlighted a part-typed tail number
    // (refreshTailHighlight, common.js:1649) without blocking anything.
    tailNbrIncomplete: (values.tailNbr?.trim().length ?? 0) > 0 && values.tailNbr!.trim().length < 5,
    retailAsdTotal: formatTotal(priceEur, hours, asdTotal({ rate: priceEur, hours, service })),
    partnerAsdTotal: formatTotal(partnerRateEur, hours, asdTotal({ rate: partnerRateEur, hours, service })),
    partnerPayoutTotal:
      payouts && partnerWithPayouts != null
        ? `Partner total: ${partnerWithPayouts.toFixed(2)} € ${partnerRateIncVat ? 'gross' : 'net'}, incl. ${payouts} payout${payouts === 1 ? '' : 's'}`
        : undefined,
    marginHint: margin === null ? undefined : `% Margin: ${margin.toFixed(1)} %`,
  }
}

/**
 * Why the "Check" button can't verify the flight yet, or null when it can.
 *
 * The verification compares the airline's schedule against the pickup time, so
 * it needs the date and time as much as the flight number. Returning a reason
 * rather than nothing is the point: a button that silently does nothing reads
 * as broken. The legacy said which field was missing (common.js:1693).
 */
export function flightCheckBlocker(values: {
  flightNumber?: string | null
  pickupDate?: string | null
  pickupTime?: string | null
}): string | null {
  if (!values.flightNumber?.trim()) return 'Enter a flight number to check it.'
  if (!values.pickupDate || !values.pickupTime) {
    return 'Enter the pickup date and time to verify the flight.'
  }
  return null
}

/**
 * What becomes of the retail price when the route, or what is known of it,
 * changes. A new route (address or vehicle) takes its rate on file, or is
 * cleared so a new one is typed. The address lookup answering later with a
 * postcode or country is still the same route: it can propose or withdraw a
 * rate, but never touches a price typed by hand.
 */
export function routePriceChange({
  price,
  proposed,
  lastProposed,
  routeChanged,
  placeChanged,
}: {
  price: number | undefined
  proposed: number | undefined
  lastProposed: number | undefined
  routeChanged: boolean
  placeChanged: boolean
}): 'propose' | 'clear' | 'keep' {
  const replaceable = routeChanged || price === undefined || (placeChanged && price === lastProposed)
  if (!replaceable) return 'keep'
  if (proposed !== undefined) return 'propose'
  return price === undefined && !routeChanged ? 'keep' : 'clear'
}
