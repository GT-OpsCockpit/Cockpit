import { IsOptional, IsString } from 'class-validator';

export class ListVipProvidersQueryDto {
  /** Matches the provider's name, email or one of its airports. */
  @IsOptional()
  @IsString()
  search?: string;

  /** Only the providers serving this airport (IATA code). */
  @IsOptional()
  @IsString()
  airportIata?: string;

  /** Only the providers of this country (ISO code). */
  @IsOptional()
  @IsString()
  countryCode?: string;
}
