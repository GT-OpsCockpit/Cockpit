import { IsIn, IsOptional, IsString } from 'class-validator';
import { TRIP_CATEGORIES, type TripCategory } from './list-trips-query.dto';

/** The filter boxes that suggest what earlier bookings already hold. */
export const TRIP_FILTER_FIELDS = ['passenger', 'refPo'] as const;
export type TripFilterField = (typeof TRIP_FILTER_FIELDS)[number];

export class TripFilterValuesQueryDto {
  @IsIn(TRIP_FILTER_FIELDS)
  field: TripFilterField;

  /** Narrows the suggestions exactly as the matching GET /trips filter would. */
  @IsOptional()
  @IsString()
  search?: string;

  /** Defaults to 'daily', like GET /trips. */
  @IsOptional()
  @IsIn(TRIP_CATEGORIES)
  category?: TripCategory;
}

export class TripFilterValuesEntity {
  values: string[];
}
