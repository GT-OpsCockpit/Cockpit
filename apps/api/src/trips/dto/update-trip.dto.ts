import { IsBoolean, IsOptional, IsString } from 'class-validator';
import { OmitType } from '@nestjs/swagger';
import { CreateTripDto } from './create-trip.dto';

// Legacy's PUT never accepts a manual ref (the ref only changes automatically,
// when the linked client account changes) — omitted here to match.
export class UpdateTripDto extends OmitType(CreateTripDto, ['ref'] as const) {
  /** "Confirm and send" checkbox — best-effort WhatsApp to the POC after saving. */
  @IsOptional()
  @IsBoolean()
  notifyDriver?: boolean;

  /** The admin's own password — required whenever the Retail net or Partner rate net changes. */
  @IsOptional()
  @IsString()
  adminPassword?: string;
}
