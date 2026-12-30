import { DateTime } from 'luxon'
import { type CreateTripDto, type TripEntity, type UpdateTripDto } from '@cockpit/shared/api'
import { pickupLocalInstant } from './trip-display'
import type { TripFormValues } from './trip-form-schema'
import { extrasFromTrip, validatedExtras } from './trip-extras'

/** Combines the form's date/time/timezone fields into the ISO instant the API's `pickupAt` expects. */
export function toPickupAt(values: TripFormValues): string {
  const zone = values.pickupTimezone || 'utc'
  return DateTime.fromISO(`${values.pickupDate}T${values.pickupTime}`, { zone }).toUTC().toISO()!
}

// Unlike an airport, a train station used to carry no code the trip
// persisted (no "railway IATA" equivalent to pickupIata) — trainNumber now
// fills that gap ("what it carries says it", same reasoning as
// carriesFlightInfo for airports), and this text-pattern match is only the
// fallback for a trip saved before trainNumber existed, or one where it was
// left blank for some other reason.
const TRAIN_STATION_PATTERN = /\b(gare|railway station|train station|station)\b/i

/** Inverse of `toPickupAt` — prefills the edit dialog's form from an existing trip. */
export function tripToFormValues(trip: TripEntity): TripFormValues {
  const local = pickupLocalInstant(trip)

  return {
    countryCode: trip.countryCode ?? '',
    area: trip.area ?? '',
    pickupDate: local.toFormat('yyyy-MM-dd'),
    pickupTime: local.toFormat('HH:mm'),
    service: trip.service,
    hours: trip.hours ?? undefined,
    vehicleType: trip.vehicleType?.name ?? '',
    paxCount: trip.paxCount ?? 1,
    clientRef: trip.client.ref,
    billing: trip.billing ?? undefined,
    passengerName: trip.passengerName,
    eventRef: trip.event?.ref ?? '',
    sticker: trip.sticker ?? '',
    pickupLocation: trip.pickupLocation,
    dropoffLocation: trip.dropoffLocation ?? '',
    instructions: trip.instructions ?? '',
    pocName: trip.pocName ?? '',
    pocPhone: trip.pocPhone ?? '',
    pocEmail: trip.pocEmail ?? '',
    driverRef: trip.driver?.ref ?? '',
    fleetRegNbr: trip.fleetVehicle?.regNbr ?? '',
    subContractor: trip.subContractor,
    partnerRef: trip.partner?.ref ?? '',
    directPartnerRef: trip.directPartner?.ref ?? '',
    subContractorNoDriver: !!trip.directPartner,
    priceEur: trip.priceEur != null ? Number(trip.priceEur) : undefined,
    noVat: trip.noVat,
    priceExVat: trip.priceExVat,
    partnerRateEur: trip.partnerRateEur != null ? Number(trip.partnerRateEur) : undefined,
    partnerRateIncVat: trip.partnerRateIncVat,
    extras: extrasFromTrip(trip.extras),
    tracking: trip.tracking,
    emailConfirmation: trip.emailConfirmation,
    flightNumber: trip.flightNumber ?? '',
    bufferTime: trip.bufferTime ?? undefined,
    fboAddress: trip.fboAddress ?? '',
    tailNbr: trip.tailNbr ?? '',
    trainNumber: trip.trainNumber ?? '',
    trainObservation: trip.trainObservation ?? '',
    nameboard: trip.nameboard ?? '',
    vipProviderId: trip.vipProviderId ?? '',
    luggageCount: trip.luggageCount ?? undefined,
    pickupIata: trip.pickupIata ?? '',
    dropoffIata: trip.dropoffIata ?? '',
    // Form-only, never stored: a saved booking is known to be an airport one
    // by the code it carries, so the flight block stays open when it reopens.
    pickupIsAirport: !!trip.pickupIata,
    dropoffIsAirport: !!trip.dropoffIata,
    pickupIsTrainStation: !!trip.trainNumber?.trim() || TRAIN_STATION_PATTERN.test(trip.pickupLocation),
    pickupTimezone: trip.timezone ?? '',
    notifyDriver: false,
  }
}

/**
 * Shared by create and update — the API accepts the same field set for both
 * (UpdateTripDto is CreateTripDto minus ref, which the form does not
 * collect). Driver/vehicle/partner assignment is what actually differs between
 * the two callers, so it's layered on by `toCreateTripDto`/`toUpdateTripDto`
 * rather than duplicated here.
 */
function toTripDto(values: TripFormValues): CreateTripDto {
  return {
    countryCode: values.countryCode,
    area: values.area,
    pickupAt: toPickupAt(values),
    // Sent alongside the instant it was used to build, so the booking is
    // re-read and announced in the zone its pickup is actually in — a country's
    // default zone is the wrong one wherever it spans several.
    pickupTimezone: values.pickupTimezone || undefined,
    pickupLocation: values.pickupLocation,
    dropoffLocation: values.dropoffLocation || undefined,
    service: values.service,
    hours: values.service === 'ASD' ? values.hours : undefined,
    instructions: values.instructions || undefined,
    clientRef: values.clientRef,
    passengerName: values.passengerName,
    // Always sent: empty takes the booking out of its event.
    eventRef: values.eventRef ?? '',
    sticker: values.sticker?.trim() || undefined,
    pocName: values.pocName || undefined,
    pocPhone: values.pocPhone || undefined,
    pocEmail: values.pocEmail || undefined,
    tracking: values.tracking,
    emailConfirmation: values.emailConfirmation,
    paxCount: values.paxCount,
    vehicleType: values.vehicleType,
    priceEur: values.priceEur,
    noVat: !!values.noVat,
    priceExVat: values.priceExVat ?? true,
    extras: validatedExtras(values.extras),
    billing: values.billing,
    flightNumber: values.flightNumber || undefined,
    bufferTime: values.bufferTime,
    // A commercial flight number takes precedence over the FBO / tail number (private aviation).
    fboAddress: values.flightNumber?.trim() ? undefined : values.fboAddress || undefined,
    tailNbr: values.flightNumber?.trim() ? undefined : values.tailNbr || undefined,
    trainNumber: values.trainNumber || undefined,
    trainObservation: values.trainObservation || undefined,
    nameboard: values.nameboard || undefined,
    vipProviderId: values.vipProviderId || undefined,
    luggageCount: values.vipProviderId ? values.luggageCount : undefined,
    pickupIata: values.pickupIata || undefined,
    dropoffIata: values.dropoffIata || undefined,
  }
}

export function toCreateTripDto(values: TripFormValues, { dispatch }: { dispatch: boolean }): CreateTripDto {
  const dto = toTripDto(values)

  // Plain "Create" never wires up an internal driver/vehicle — that's reserved for
  // "Create & Dispatch". A Sub-C assignment is kept either way: the booking is
  // farmed out from the moment it's created, dispatch or not.
  if (dispatch) {
    dto.driverRef = values.driverRef || undefined
    dto.fleetRegNbr = values.fleetRegNbr || undefined
  }
  if (values.subContractor) {
    dto.subContractor = true
    if (values.subContractorNoDriver) {
      dto.directPartnerRef = values.directPartnerRef || undefined
    } else {
      dto.partnerRef = values.partnerRef || undefined
    }
    dto.partnerRateEur = values.partnerRateEur
    dto.partnerRateIncVat = !!values.partnerRateIncVat
  }

  return dto
}

export function toUpdateTripDto(
  values: TripFormValues,
  { notifyDriver, adminPassword }: { notifyDriver: boolean; adminPassword?: string },
): UpdateTripDto {
  return {
    ...toTripDto(values),
    adminPassword: adminPassword || undefined,
    // Unlike the creation bar, the edit dialog is also where driver/vehicle/partner
    // reassignment happens (the legacy's per-cell quick-popups were deliberately not
    // ported — see the handoff doc) — so these are always sent, never gated.
    driverRef: values.driverRef || undefined,
    fleetRegNbr: values.fleetRegNbr || undefined,
    subContractor: values.subContractor,
    // Un-ticking Sub-C is how a booking is taken back in-house, so the detach
    // has to be *said*: an omitted key never reaches the API's
    // `if (dto.partnerRef !== undefined)`, and the booking silently keeps its
    // partner. Legacy said it the same way — quickUpdateTrip(trip, {
    // subContractor: false, partnerRef: '' }), common.js:2795-2802.
    partnerRef: values.subContractor && !values.subContractorNoDriver ? values.partnerRef || undefined : '',
    // Same "un-ticking sends an explicit clear" rule as partnerRef above,
    // for the bare-partner-company case.
    directPartnerRef: values.subContractor && values.subContractorNoDriver ? values.directPartnerRef || undefined : '',
    // Sent whatever the Sub-C state: this PUT replaces the booking, so an
    // omitted rate is a cleared rate. The legacy always echoed it back
    // (tripToPutPayload, common.js:3286-3300) and kept the field visible in the
    // edit popup regardless — what a partner was quoted survives taking the job
    // back. It also keeps `priceChanged` (trip-assignment) from reading the
    // loss as a price edit and 403-ing a DISPATCHER.
    partnerRateEur: values.partnerRateEur,
    partnerRateIncVat: !!values.partnerRateIncVat,
    notifyDriver,
  }
}
