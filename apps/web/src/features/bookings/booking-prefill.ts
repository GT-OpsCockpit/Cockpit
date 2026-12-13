import type { BookingPrefill } from './booking-create-dialog'
import type { TripFormValues } from './trip-form-schema'

/** A row's known client/driver/vehicle laid over the form's starting values. */
export function withPrefill(base: TripFormValues, prefill?: BookingPrefill): TripFormValues {
  if (!prefill) return base
  return {
    ...base,
    ...(prefill.clientRef !== undefined && { clientRef: prefill.clientRef }),
    // Same rule as picking the customer in the form: ticked when it has a POC
    // email (see docs/feature-requests/client-email-confirmation.md).
    ...(prefill.clientRef !== undefined && { emailConfirmation: !!prefill.clientPocEmail }),
    ...(prefill.driverRef !== undefined && { driverRef: prefill.driverRef }),
    ...(prefill.subContractor !== undefined && { subContractor: prefill.subContractor }),
    ...(prefill.partnerRef !== undefined && { partnerRef: prefill.partnerRef }),
    ...(prefill.vehicleType !== undefined && { vehicleType: prefill.vehicleType }),
    ...(prefill.fleetRegNbr !== undefined && { fleetRegNbr: prefill.fleetRegNbr }),
  }
}
