import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsString,
  Matches,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  IsCountryCode,
  IsEmailFormat,
  IsPhone,
} from '../../common/validators/contact.validators';

/** The mark-up choices: 5 % to 50 %, in steps of 5. */
export const MARK_UP_PERCENTS = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50];

/** One airport the provider serves, with its rate grid (net of VAT) and mark-up. */
export class VipProviderRateDto {
  /** The airport's IATA code ("CDG"); stored upper-case. */
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @Matches(/^[A-Z]{3}$/, {
    message: 'airportIata must be a 3-letter IATA code.',
  })
  airportIata: string;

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

  /** The departures (service ending at the airport) cost the same as the arrivals above. */
  @IsBoolean()
  sameForDepartures: boolean;

  // The departures' own grid: required unless they are the same as the arrivals.
  @ValidateIf((o: VipProviderRateDto) => o.sameForDepartures === false)
  @IsNumber()
  @Min(0)
  departureBaseRate?: number;

  @ValidateIf((o: VipProviderRateDto) => o.sameForDepartures === false)
  @IsInt()
  @Min(0)
  departurePaxIncluded?: number;

  @ValidateIf((o: VipProviderRateDto) => o.sameForDepartures === false)
  @IsInt()
  @Min(0)
  departureLuggageIncluded?: number;

  @ValidateIf((o: VipProviderRateDto) => o.sameForDepartures === false)
  @IsNumber()
  @Min(0)
  departureExtraPaxRate?: number;

  @ValidateIf((o: VipProviderRateDto) => o.sameForDepartures === false)
  @IsNumber()
  @Min(0)
  departureExtraLuggageRate?: number;

  @ValidateIf((o: VipProviderRateDto) => o.sameForDepartures === false)
  @IsIn(MARK_UP_PERCENTS)
  departureMarkUpPercent?: number;
}

/** A provider of VIP Meet & Greet service at commercial airports. Every field is required. */
export class CreateVipProviderDto {
  @IsString()
  @MinLength(1)
  name: string;

  @IsCountryCode()
  countryCode: string;

  @IsEmailFormat()
  email: string;

  @IsPhone()
  phone: string;

  /** Rates are quoted incl. VAT (TTC) rather than excl. VAT (HT) — only meaningful for a provider in France. */
  @IsBoolean()
  pricesIncludeVat: boolean;

  /** The airports served, each with its own rates. At least one, no airport twice. */
  @IsArray()
  @ArrayMinSize(1, { message: 'At least one airport is required.' })
  @ValidateNested({ each: true })
  @Type(() => VipProviderRateDto)
  rates: VipProviderRateDto[];
}
