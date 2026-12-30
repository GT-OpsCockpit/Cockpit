import { IsEnum, IsOptional, IsString } from 'class-validator';
import { SubcontractEmailKind } from './subcontract-email-query.dto';

export class DispatchDriverQueryDto {
  @IsEnum(SubcontractEmailKind)
  kind: SubcontractEmailKind;
}

/** What the dispatcher reviewed; without it the trip is only marked as sent. */
export class DispatchDriverDto {
  @IsOptional()
  @IsString()
  subject?: string;

  @IsOptional()
  @IsString()
  body?: string;
}
