import { ApiProperty } from '@nestjs/swagger';
import { PublicTripEntity } from './public-trip.entity';

export enum ClientTrackStatus {
  ACTIVE = 'ACTIVE',
  EXPIRED = 'EXPIRED',
  CANCELLED = 'CANCELLED',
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
}
