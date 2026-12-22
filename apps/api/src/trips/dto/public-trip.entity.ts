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
 * Redacted projection served over the unauthenticated ref links
 * (/driver/:ref, /track/:ref) — unlike TripEntity, this one is reachable
 * without a session, so it never carries price/VAT/billing or the full
 * client/driver records, only what the legacy's own public pages exposed
 * (see chauffeur.html/dashboard.html). `pocName`/`pocPhone`/`instructions`
 * are only populated for the driver view (see toPublicTrip in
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
  steps: TripStepEntity[];
}

/** Public counterpart to TripActionResponseEntity — returned by the public notify() endpoint. */
export class PublicTripActionResponseEntity {
  ok: boolean;
  trip: PublicTripEntity;
  skipped?: boolean;
}
