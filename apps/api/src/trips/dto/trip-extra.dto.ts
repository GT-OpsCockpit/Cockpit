import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

/** One extra line — see docs/feature-requests/booking-extras.md. */
export class TripExtraLineDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  description: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(1000)
  quantity: number;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1_000_000)
  unitPriceEur: number;

  /** The unit price is gross (incl. VAT) rather than net. */
  @IsBoolean()
  incVat: boolean;

  /** 0.1, 0.2, or 0 for no VAT. */
  @IsIn([0, 0.1, 0.2])
  vatRate: number;
}

export class TripExtraDto extends TripExtraLineDto {
  /** What the sub-contracted partner is paid for it. */
  @IsOptional()
  @ValidateNested()
  @Type(() => TripExtraLineDto)
  payout?: TripExtraLineDto;
}
