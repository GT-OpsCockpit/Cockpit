import { OmitType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  ValidateNested,
} from 'class-validator';
import { IsCountryCode } from '../../common/validators/contact.validators';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_PLACES = 30;

export class ClientEventPlaceDto {
  /** Set on an edit, for a place that stays. */
  @IsOptional()
  @IsString()
  id?: string;

  @IsCountryCode()
  countryCode: string;

  @IsString()
  area: string;

  /** `yyyy-MM-dd` */
  @Matches(DAY)
  @IsDateString({ strict: true })
  startDate: string;

  /** `yyyy-MM-dd`, inclusive */
  @Matches(DAY)
  @IsDateString({ strict: true })
  endDate: string;
}

export class CreateClientEventDto {
  @IsString()
  @IsNotEmpty()
  clientRef: string;

  @IsString()
  @IsNotEmpty()
  name: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_PLACES)
  @ValidateNested({ each: true })
  @Type(() => ClientEventPlaceDto)
  places: ClientEventPlaceDto[];
}

/** The client stays: its number is in the event's, and in its bookings'. */
export class UpdateClientEventDto extends OmitType(CreateClientEventDto, [
  'clientRef',
] as const) {}
