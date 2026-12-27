import { clientDisplayName, driverLabel, missionWindow } from '@cockpit/shared';
import { TripStepEntity } from './dto/trip.entity';
import { PublicTripEntity } from './dto/public-trip.entity';
import { travelInfo, type TripForTravelInfo } from './travel-info.util';

interface DriverForDisplay {
  ref: string;
  firstName: string | null;
  lastName: string | null;
  company: string | null;
}

export interface TripForPublicView extends TripForTravelInfo {
  ref: string;
  tracking: boolean;
  assignmentCancelled: boolean;
  passengerName: string;
  sticker: string | null;
  paxCount: number | null;
  pocName: string | null;
  pocPhone: string | null;
  pickupAt: Date;
  timezone: string | null;
  pickupLocation: string;
  dropoffLocation: string | null;
  instructions: string | null;
  vehicleType: { name: string } | null;
  pickupIata: string | null;
  flightNumber: string | null;
  tailNbr: string | null;
  trainNumber: string | null;
  nameboard: string | null;
  nameboardUrl: string | null;
  client: {
    ref: string;
    company: string | null;
    contactFirstName: string | null;
    contactLastName: string | null;
  };
  // `ref` and `company` are what driverLabel falls back on: a partner may be
  // a company with nobody named on it.
  driver: DriverForDisplay | null;
  partner: DriverForDisplay | null;
  steps: TripStepEntity[];
}

export function toPublicTrip(
  trip: TripForPublicView,
  viewerIsDriver: boolean,
): PublicTripEntity {
  return {
    ref: trip.ref,
    tracking: trip.tracking,
    assignmentCancelled: trip.assignmentCancelled,
    clientName: clientDisplayName(trip.client),
    clientRef: trip.client.ref,
    // driverLabel, not driverDisplayName: a partner company with nobody named
    // on file has no first/last name, and the passenger page then read
    // "Driver — To be confirmed" on a booking that was very much assigned.
    driverName:
      trip.driver || trip.partner
        ? driverLabel((trip.driver ?? trip.partner)!)
        : null,
    passengerName: trip.passengerName,
    sticker: trip.sticker,
    paxCount: trip.paxCount,
    pocName: viewerIsDriver ? trip.pocName : null,
    pocPhone: viewerIsDriver ? trip.pocPhone : null,
    instructions: viewerIsDriver ? trip.instructions : null,
    pickupAt: trip.pickupAt,
    timezone: trip.timezone,
    pickupLocation: trip.pickupLocation,
    dropoffLocation: trip.dropoffLocation,
    vehicleTypeName: trip.vehicleType?.name ?? null,
    travel: travelInfo(trip),
    // What the driver needs at the pickup; the passenger's track view has no use for it.
    pickupIata: viewerIsDriver ? trip.pickupIata : null,
    flightNumber: viewerIsDriver ? trip.flightNumber : null,
    tailNbr: viewerIsDriver ? trip.tailNbr : null,
    trainNumber: viewerIsDriver ? trip.trainNumber : null,
    nameboard: viewerIsDriver ? trip.nameboard : null,
    nameboardUrl: viewerIsDriver ? trip.nameboardUrl : null,
    trackingFrom: viewerIsDriver ? missionWindow(trip.pickupAt).from : null,
    trackingUntil: viewerIsDriver ? missionWindow(trip.pickupAt).until : null,
    steps: trip.steps,
  };
}

/** What the driver app keeps of a trip cancelled after it was sent (CancelledTripCard). */
export interface CancelledTripCard {
  ref: string;
  pickupAt: Date;
  timezone: string | null;
  pickupLocation: string;
  dropoffLocation: string | null;
  passengerName: string;
  paxCount: number | null;
  vehicleTypeName: string | null;
  clientName: string;
  clientRef: string;
}

/**
 * A cancelled trip as the driver app lists it: the card only, flagged
 * cancelled, with no steps, contact or instructions to act on.
 */
export function toCancelledTrip(card: CancelledTripCard): PublicTripEntity {
  return {
    ref: card.ref,
    tracking: false,
    assignmentCancelled: true,
    clientName: card.clientName,
    clientRef: card.clientRef,
    driverName: null,
    passengerName: card.passengerName,
    sticker: null,
    paxCount: card.paxCount,
    pocName: null,
    pocPhone: null,
    instructions: null,
    pickupAt: card.pickupAt,
    timezone: card.timezone,
    pickupLocation: card.pickupLocation,
    dropoffLocation: card.dropoffLocation,
    vehicleTypeName: card.vehicleTypeName,
    travel: null,
    pickupIata: null,
    flightNumber: null,
    tailNbr: null,
    trainNumber: null,
    nameboard: null,
    nameboardUrl: null,
    trackingFrom: null,
    trackingUntil: null,
    steps: [],
  };
}
