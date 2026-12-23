import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsOptional,
  IsString,
} from 'class-validator';

export class CreateQuoteDto {
  /** Bookings of one same account, all of them priced and not yet invoiced. */
  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  tripRefs: string[];

  /** Last day the quote holds, `yyyy-MM-dd`. */
  @IsDateString()
  validUntil: string;

  @IsOptional()
  @IsString()
  refPo?: string;

  /** Print net prices only, rather than net, VAT and gross. */
  @IsOptional()
  @IsBoolean()
  netOnly?: boolean;
}
