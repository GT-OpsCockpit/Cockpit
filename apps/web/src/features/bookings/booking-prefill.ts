import type { BookingPrefill } from './booking-create-dialog'
import type { TripFormValues } from './trip-form-schema'

/**
 * Draft values put under a customer. Another customer than the draft's: the POC,
 * the event and the sticker were the former one's, and emailing them is ticked by hand, for that customer
 * (see docs/feature-requests/client-email-confirmation.md).
 */
export function forCustomer(values: TripFormValues, clientRef: string): TripFormValues {
  if (values.clientRef === clientRef) return values
  return { ...values, clientRef, eventRef: '', sticker: '', pocName: '', pocPhone: '', pocEmail: '', emailConfirmation: false }
}

/** A row's known client/driver/vehicle laid over the form's starting values. */
export function withPrefill(base: TripFormValues, prefill?: BookingPrefill): TripFormValues {
  if (!prefill) return base
  return {
    ...(prefill.clientRef !== undefined ? forCustomer(base, prefill.clientRef) : base),
    ...(prefill.driverRef !== undefined && { driverRef: prefill.driverRef }),
    ...(prefill.subContractor !== undefined && { subContractor: prefill.subContractor }),
    ...(prefill.partnerRef !== undefined && { partnerRef: prefill.partnerRef }),
    ...(prefill.vehicleType !== undefined && { vehicleType: prefill.vehicleType }),
    ...(prefill.fleetRegNbr !== undefined && { fleetRegNbr: prefill.fleetRegNbr }),
  }
}
