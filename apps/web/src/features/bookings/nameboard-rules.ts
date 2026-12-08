/**
 * When the meet-and-greet sign is needed. Only the PICKUP counts — a drop-off
 * at an airport has nobody to hold a sign up — and a private flight needs none:
 * its passenger is met at the aircraft.
 */
export interface NameboardInput {
  pickupIata?: string | null
  pickupIsAirport?: boolean
  pickupIsTrainStation?: boolean
  flightNumber?: string | null
  tailNbr?: string | null
}

const pickupIsAirport = (v: NameboardInput) => !!v.pickupIata || !!v.pickupIsAirport

/** The pickup is an airport or a train station: the sign can be filled in. */
export function nameboardApplies(v: NameboardInput): boolean {
  return pickupIsAirport(v) || !!v.pickupIsTrainStation
}

/** An airport pickup with a tail number and no commercial flight number: a private jet. */
export function isPrivateFlight(v: NameboardInput): boolean {
  return pickupIsAirport(v) && !v.flightNumber?.trim() && !!v.tailNbr?.trim()
}

/** The sign must be filled in before the booking can be saved. */
export function nameboardRequired(v: NameboardInput): boolean {
  return nameboardApplies(v) && !isPrivateFlight(v)
}
