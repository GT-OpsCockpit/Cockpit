import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsString, Matches, MinLength, ValidateIf } from 'class-validator';
import {
  IsCountryCode,
  IsEmailFormat,
  IsPhone,
} from '../../common/validators/contact.validators';

/** A provider of VIP Meet & Greet service at a commercial airport. */
export class CreateVipProviderDto {
  @IsString()
  @MinLength(1)
  name: string;

  /** The airport's IATA code ("CDG"); stored upper-case. */
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @Matches(/^[A-Z]{3}$/, { message: 'airportIata must be a 3-letter IATA code.' })
  airportIata: string;

  @IsOptional()
  @IsString()
  airportName?: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @ValidateIf((o: CreateVipProviderDto) => o.countryCode !== '')
  @IsCountryCode()
  countryCode?: string;

  @IsOptional()
  @IsString()
  contactName?: string;

  @IsEmailFormat()
  email: string;

  // Blank accepted: the edit form sends '' to clear the number.
  @IsOptional()
  @ValidateIf((o: CreateVipProviderDto) => o.phone !== '')
  @IsPhone()
  phone?: string;

  @IsOptional()
  @IsString()
  website?: string;

  /** What the provider offers (meet & greet, fast track, lounge…). */
  @IsOptional()
  @IsString()
  services?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}
