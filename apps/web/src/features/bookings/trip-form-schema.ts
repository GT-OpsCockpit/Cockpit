import { z } from 'zod'
import { STICKER_MAX_LENGTH } from '@cockpit/shared'
import { TripEntityBilling, TripEntityService } from '@cockpit/shared/api'
import { optionalPhone } from '@/lib/contact-fields'
import { nameboardRequired } from './nameboard-rules'
import { extrasSchema, hasOpenLine } from './trip-extras'

// Bounds whose message is shown verbatim by <FormMessage>, so they say what
// the field is rather than what the constraint is — Zod's own default
// ("Too small: expected number to be >=1") reached the screen otherwise.
const PAX_RANGE = 'Pax nb must be between 1 and 50.'
const NEGATIVE_PRICE = 'A price cannot be negative.'
const NEGATIVE_BUFFER = 'Buffer time cannot be negative.'

export const tripFormSchema = z
  .object({
    countryCode: z.string().min(1, 'Country is required.'),
    area: z.string().min(1, 'Area is required.'),
    pickupDate: z.string().min(1, 'Date is required.'),
    pickupTime: z.string().min(1, 'Time is required.'),
    service: z.enum([TripEntityService.TSF, TripEntityService.ASD, TripEntityService.SPEC]),
    hours: z.number().optional(),
    vehicleType: z.string().min(1, 'Vehicle is required.'),
    paxCount: z.number().int(PAX_RANGE).min(1, PAX_RANGE).max(50, PAX_RANGE),
    clientRef: z.string().min(1, 'Customer is required.'),
    // Not asked in a booking: how a customer pays is decided once, when the customer is
    // created. Left out on a new booking, the server takes the customer's; a saved
    // booking keeps its own.
    billing: z.enum([TripEntityBilling.ACCOUNT, TripEntityBilling.CASH, TripEntityBilling.CARD]).optional(),
    passengerName: z.string().min(1, 'Passenger name is required.'),
    /** The customer's event it belongs to; empty for an ordinary booking. */
    eventRef: z.string().optional(),
    /** An event's booking only — the API drops it for any other. */
    sticker: z.string().max(STICKER_MAX_LENGTH, `${STICKER_MAX_LENGTH} characters at most.`).optional(),
    pickupLocation: z.string().min(1, 'Pickup location is required.'),
    dropoffLocation: z.string().optional(),
    instructions: z.string().optional(),
    pocName: z.string().optional(),
    pocPhone: optionalPhone(),
    // Not typed: follows the contact picked in POC Name, who then gets the client emails too.
    pocEmail: z.string().optional(),
    driverRef: z.string().optional(),
    fleetRegNbr: z.string().optional(),
    subContractor: z.boolean(),
    partnerRef: z.string().optional(),
    // A Partner *company* to farm the job out to with no driver of theirs
    // picked yet — mutually exclusive with partnerRef, see the superRefine
    // below. The "Partner" field in the form flips between the two based on
    // its own "No specific driver" toggle (subContractorNoDriver).
    directPartnerRef: z.string().optional(),
    subContractorNoDriver: z.boolean().optional(),
    priceEur: z.number().min(0, NEGATIVE_PRICE).optional(),
    // The price is final, no VAT added or shown (CGI art. 259 A, 4°).
    noVat: z.boolean().optional(),
    // priceEur is entered excluding VAT. False only on a booking saved before that
    // switch, whose price is still a VAT-included amount.
    priceExVat: z.boolean().optional(),
    partnerRateEur: z.number().min(0, NEGATIVE_PRICE).optional(),
    // The partner rate is gross (incl. VAT) rather than net.
    partnerRateIncVat: z.boolean().optional(),
    extras: extrasSchema,
    tracking: z.boolean(),
    emailConfirmation: z.boolean(),
    flightNumber: z.string().optional(),
    bufferTime: z.number().int(NEGATIVE_BUFFER).min(0, NEGATIVE_BUFFER).optional(),
    fboAddress: z.string().optional(),
    tailNbr: z.string().optional(),
    nameboard: z.string().optional(),
    // The VIP M&G provider booked for this trip ('' = none).
    vipProviderId: z.string().optional(),
    // Number of bags — asked once a VIP M&G provider is chosen.
    luggageCount: z.number().int('Whole number of bags.').min(0, 'Number of bags cannot be negative.').optional(),
    pickupIata: z.string().optional(),
    dropoffIata: z.string().optional(),
    pickupTimezone: z.string().optional(),
    // Located addresses' postal codes and the drop-off's country: form-only
    // (never sent) — used to match a customer's price list and to swap the
    // route. Without them in the schema the resolver silently drops them.
    pickupPostalCode: z.string().optional(),
    dropoffPostalCode: z.string().optional(),
    dropoffCountryCode: z.string().optional(),
    // The registered passenger picked for this booking (form-only; the
    // passenger's name and phone are what is saved on the booking).
    passengerRef: z.string().optional(),
    // Train pickup details — persisted (Trip.trainNumber/trainObservation).
    trainNumber: z.string().optional(),
    trainObservation: z.string().optional(),
    /** Whether the located pickup is a train station (form-only, like pickupIsAirport). */
    pickupIsTrainStation: z.boolean().optional(),
    /**
     * Whether the located pickup/drop-off is an airport. Form-only, never
     * sent: the flight block used to appear only once an IATA code was known,
     * and geocoding does not always return one — an airport pickup with no
     * IATA on file then had nowhere to enter its flight number at all. The
     * legacy opened its Flight info popup on "is an airport" (common.js:1406).
     */
    pickupIsAirport: z.boolean().optional(),
    dropoffIsAirport: z.boolean().optional(),
    notifyDriver: z.boolean().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.service !== TripEntityService.ASD && !data.dropoffLocation?.trim()) {
      ctx.addIssue({
        code: 'custom',
        path: ['dropoffLocation'],
        message: 'Drop-off location is required (except for an ASD service).',
      })
    }
    if (data.service === TripEntityService.ASD) {
      if (data.hours === undefined || data.hours < 2 || data.hours > 48 || !Number.isInteger(data.hours * 2)) {
        ctx.addIssue({
          code: 'custom',
          path: ['hours'],
          message: 'Duration is required for an ASD service, between 2h and 48h (in half hours).',
        })
      }
    }
    // An airport pickup is a meet-and-greet: the booking cannot be created
    // without its flight details. Commercial → the flight number. Private →
    // the tail number AND the handling agent's address (FBO). The legacy forced
    // its Flight info popup open here; the block is inline now, so nothing asked
    // and the booking went out blind. Mirrored server-side in
    // common/business/booking-fields.ts (which only knows the IATA code).
    if (data.pickupIsAirport && !data.flightNumber?.trim()) {
      if (!data.tailNbr?.trim()) {
        ctx.addIssue({
          code: 'custom',
          path: ['flightNumber'],
          message: 'Airport pickup: enter the flight number, or the tail number for a private flight.',
        })
      }
      if (!data.fboAddress?.trim()) {
        ctx.addIssue({
          code: 'custom',
          path: ['fboAddress'],
          message: 'Private flight: the FBO address is required.',
        })
      }
    }
    // A VIP M&G service needs the number of bags, and — when it ends with a
    // drop-off at an airport (a departure) — the departure flight.
    if (data.vipProviderId) {
      if (data.luggageCount === undefined || Number.isNaN(data.luggageCount)) {
        ctx.addIssue({
          code: 'custom',
          path: ['luggageCount'],
          message: 'Number of bags is required for a VIP M&G service.',
        })
      }
      if (data.dropoffIata?.trim() && !data.flightNumber?.trim()) {
        ctx.addIssue({
          code: 'custom',
          path: ['flightNumber'],
          message: 'Departure flight is required for a VIP M&G service ending at an airport.',
        })
      }
    }
    // The meet-and-greet sign: mandatory for an airport or train station
    // PICKUP (not a drop-off), and not for a private jet. It starts out as the
    // passenger's name, so this only fires when it was cleared.
    if (nameboardRequired(data) && !data.nameboard?.trim()) {
      ctx.addIssue({
        code: 'custom',
        path: ['nameboard'],
        message: 'Nameboard is required for an airport or station pickup (not for a private flight).',
      })
    }
    if (data.service === TripEntityService.SPEC && !data.instructions?.trim()) {
      ctx.addIssue({
        code: 'custom',
        path: ['instructions'],
        message: 'Instructions are required for a SPEC service.',
      })
    }
    // Farming a job out no longer requires agreeing a price for it up front —
    // unlike the legacy's sub-contract popup ("Enter the Partner rate net to
    // validate the subcontracting", common.js:2812), which this form replaces.
    // Both Retail price and Partner rate net can be left blank at creation and
    // filled in once they're known, same as for a booking that isn't farmed
    // out at all.
    // …naming who it is farmed out to is still required, though. The legacy kept the submit button
    // greyed out until the Partner company was entered (refreshFormGuards,
    // common.js:1046-1054). Saved without one, the booking is farmed out to
    // nobody: the server pins it at "Sent" and never re-arms Send
    // (decideAssignment's `locked`), so it quietly goes nowhere.
    // The client price must be on the booking: proposed from the route's rate
    // when there is one, otherwise typed.
    if (data.priceEur === undefined || Number.isNaN(data.priceEur)) {
      ctx.addIssue({
        code: 'custom',
        path: ['priceEur'],
        message: 'Retail price is required.',
      })
    }
    // An extra typed but never validated would be lost without a word.
    if (hasOpenLine(data.extras, data.subContractor)) {
      ctx.addIssue({ code: 'custom', path: ['extras'], message: 'Validate the open extra line with ✓, or remove it.' })
    }
    if (data.subContractor) {
      const hasDriver = !!data.partnerRef?.trim()
      const hasCompanyOnly = !!data.directPartnerRef?.trim()
      if (!hasDriver && !hasCompanyOnly) {
        ctx.addIssue({
          code: 'custom',
          path: data.subContractorNoDriver ? ['directPartnerRef'] : ['partnerRef'],
          message: 'Partner company is required to sub-contract a booking.',
        })
      }
    }
  })

export type TripFormValues = z.infer<typeof tripFormSchema>

export function tripFormDefaults(): TripFormValues {
  return {
    countryCode: '',
    // No default Area: "Local" is only valid in France and no country is
    // chosen yet, so seeding it would be seeding an invalid value (see
    // AreaField / common/business/area-suggestions.ts).
    area: '',
    pickupDate: '',
    pickupTime: '',
    service: TripEntityService.TSF,
    hours: undefined,
    vehicleType: '',
    paxCount: 1,
    clientRef: '',
    billing: undefined,
    passengerName: '',
    eventRef: '',
    sticker: '',
    pickupLocation: '',
    dropoffLocation: '',
    instructions: '',
    pocName: '',
    pocPhone: '',
    pocEmail: '',
    driverRef: '',
    fleetRegNbr: '',
    subContractor: false,
    partnerRef: '',
    directPartnerRef: '',
    subContractorNoDriver: false,
    priceEur: undefined,
    noVat: false,
    priceExVat: true,
    partnerRateEur: undefined,
    partnerRateIncVat: false,
    extras: [],
    // Both opt-in — see docs/feature-requests/client-email-confirmation.md.
    tracking: false,
    emailConfirmation: false,
    flightNumber: '',
    bufferTime: undefined,
    fboAddress: '',
    tailNbr: '',
    nameboard: '',
    vipProviderId: '',
    pickupIata: '',
    dropoffIata: '',
    pickupTimezone: '',
    pickupIsAirport: false,
    dropoffIsAirport: false,
    notifyDriver: false,
  }
}
