import { Transform } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsString,
  Matches,
  Min,
  MinLength,
} from 'class-validator';
import {
  IsCountryCode,
  IsEmailFormat,
  IsPhone,
} from '../../common/validators/contact.validators';

/** The mark-up choices: 5 % to 50 %, in steps of 5. */
export const MARK_UP_PERCENTS = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50];

const toIataList = ({ value }: { value: unknown }): unknown =>
  Array.isArray(value)
    ? [...new Set(value.map((v) => (typeof v === 'string' ? v.trim().toUpperCase() : v)))]
    : value;

/** A provider of VIP Meet & Greet service at commercial airports. Every field is required. */
export class CreateVipProviderDto {
  @IsString()
  @MinLength(1)
  name: string;

  @IsEmailFormat()
  email: string;

  @IsPhone()
  phone: string;

  @IsCountryCode()
  countryCode: string;

  /** The airports served, as IATA codes ("CDG"); stored upper-case, without duplicates. */
  @Transform(toIataList)
  @IsArray()
  @ArrayMinSize(1, { message: 'At least one airport is required.' })
  @Matches(/^[A-Z]{3}$/, { each: true, message: 'Each airport must be a 3-letter IATA code.' })
  airports: string[];

  @IsNumber()
  @Min(0)
  baseRate: number;

  @IsInt()
  @Min(0)
  paxIncluded: number;

  @IsInt()
  @Min(0)
  luggageIncluded: number;

  @IsNumber()
  @Min(0)
  extraPaxRate: number;

  @IsNumber()
  @Min(0)
  extraLuggageRate: number;

  @IsIn(MARK_UP_PERCENTS)
  markUpPercent: number;
}
