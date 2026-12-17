import { ApiProperty } from '@nestjs/swagger';
import { PublicTripEntity } from './public-trip.entity';

export enum ClientTrackStatus {
  ACTIVE = 'ACTIVE',
  EXPIRED = 'EXPIRED',
  CANCELLED = 'CANCELLED',
}

/** The ETA at the destination — see client-eta.util.ts. */
export class ClientEtaEntity {
  /** "ETA at destination" (transfers only, never a disposal). */
  label: string;
  /** e.g. "15:40 local time (09:40 New York time)". */
  value: string;
}

/**
 * What the client tracking link (/track/<token>) shows. The trip itself only
 * while the link is active: an expired or cancelled link reveals nothing but
 * its status.
 */
export class ClientTrackEntity {
  @ApiProperty({ enum: ClientTrackStatus, enumName: 'ClientTrackStatus' })
  status: ClientTrackStatus;

  /** Ref of the trip, for the live-update stream — only while active. */
  @ApiProperty({ type: 'string', nullable: true })
  ref: string | null;

  @ApiProperty({ type: PublicTripEntity, nullable: true })
  trip: PublicTripEntity | null;

  /** Only while active, and only when the trip has an estimate. */
  @ApiProperty({ type: ClientEtaEntity, nullable: true })
  eta: ClientEtaEntity | null;
}

/** The client tracking link's token, for the Bookings board's ref (ref-opens-client-tracking.md). */
export class ClientTrackTokenEntity {
  token: string;
}
