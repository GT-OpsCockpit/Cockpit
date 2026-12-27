import { ApiProperty } from '@nestjs/swagger';
import { TripStepKind } from '../../../generated/prisma/enums';

export class PositionEntity {
  lat: number;
  lng: number;
  at: Date;
}

export class PositionTrackingEntity {
  /** False outside the mission window: the app stops sending. */
  tracking: boolean;
}

/** A driver on a mission, as the dispatch Live map shows them. */
export class LiveMapEntryEntity {
  ref: string;
  driverName: string;
  @ApiProperty({ enum: TripStepKind, nullable: true })
  step: TripStepKind | null;
  pickupAt: Date;
  @ApiProperty({ type: 'string', nullable: true })
  timezone: string | null;
  pickupLocation: string;
  /** APP: the driver app; LINK: the partner chauffeur page (no alerts). */
  @ApiProperty({ enum: ['APP', 'LINK'] })
  mode: 'APP' | 'LINK';
  /** OK, STALE (no position for 10 min), OFF (location off), LINK (grey). */
  @ApiProperty({ enum: ['OK', 'STALE', 'OFF', 'LINK'] })
  state: 'OK' | 'STALE' | 'OFF' | 'LINK';
  @ApiProperty({ type: PositionEntity, nullable: true })
  position: PositionEntity | null;
}
