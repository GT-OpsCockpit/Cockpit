import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

export const CLIENT_EVENT_STATUSES = [
  'open',
  'to-validate',
  'validated',
] as const;

export class ListClientEventsQueryDto {
  /** Event name or number, client name or number. */
  @IsOptional()
  @IsString()
  search?: string;

  /** Only that client's. */
  @IsOptional()
  @IsString()
  clientRef?: string;

  /** `open`: not validated yet. `to-validate`: those of them that are over. `validated`: in Invoicing. */
  @IsOptional()
  @IsIn(CLIENT_EVENT_STATUSES)
  status?: (typeof CLIENT_EVENT_STATUSES)[number];

  /** With `area`: happening at that very place — the rules EventLinkService applies on write. */
  @IsOptional()
  @IsString()
  countryCode?: string;

  @IsOptional()
  @IsString()
  area?: string;

  /** Not over yet — at that place, when one is given. */
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  notEnded?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}
