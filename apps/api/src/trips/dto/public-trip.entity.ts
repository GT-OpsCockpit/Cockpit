import { ApiProperty } from '@nestjs/swagger';
import { TripStepEntity } from './trip.entity';

/** The flight or train under the pickup time — see travel-info.util.ts. */
export class TravelInfoEntity {
  /** e.g. "✈ Arrival · Flight", "✈ Departure · Private jet", "🚆 Arrival · Train". */
  label: string;
  /** e.g. "CDG · AF 1234", "LBG · Tail F-HXYZ", "TGV 6201". */
  main: string;
  /** The FBO, or the train remark. */
  detail: string | null;
}

/**
 * Redacted projection served to a trip's signed-in driver (/driver/:ref, the
 * driver app) and, with less in it, over the client's link (/track/:token) —
 * unlike TripEntity, this one leaves the dispatch team, so it never carries price/VAT/billing or the full
 * client/driver records, only what the legacy's own public pages exposed
 * (see chauffeur.html/dashboard.html). `pocName`/`pocPhone`/`instructions`
 * and the flight/train/nameboard details are only populated for the driver
 * view (the driver link, and the driver app's trip list) (see toPublicTrip in
 * public-trip.mapper.ts) — null for the track view, same as legacy.
 */
export class PublicTripEntity {
  ref: string;
  tracking: boolean;
  assignmentCancelled: boolean;
  clientName: string;
  clientRef: string;
  driverName: string | null;
  passengerName: string;
  /** Event bookings only: how the agency tells the cars apart. */
  sticker: string | null;
  paxCount: number | null;
  pocName: string | null;
  pocPhone: string | null;
  pickupAt: Date;
  timezone: string | null;
  pickupLocation: string;
  dropoffLocation: string | null;
  vehicleTypeName: string | null;
  instructions: string | null;
  /** Flight or train, arrival or departure — shown to every viewer. */
  @ApiProperty({ type: TravelInfoEntity, nullable: true })
  travel: TravelInfoEntity | null;
  pickupIata: string | null;
  flightNumber: string | null;
  tailNbr: string | null;
  trainNumber: string | null;
  nameboard: string | null;
  nameboardUrl: string | null;
  /**
   * Driver view only: when the app sends the driver's position for this trip
   * (once accepted) — docs/feature-requests/driver-gps-tracking.md.
   */
  @ApiProperty({ type: 'string', format: 'date-time', nullable: true })
  trackingFrom: Date | null;
  @ApiProperty({ type: 'string', format: 'date-time', nullable: true })
  trackingUntil: Date | null;
  steps: TripStepEntity[];
}

/** Public counterpart to TripActionResponseEntity — returned by the public notify() endpoint. */
export class PublicTripActionResponseEntity {
  ok: boolean;
  trip: PublicTripEntity;
  skipped?: boolean;
}
