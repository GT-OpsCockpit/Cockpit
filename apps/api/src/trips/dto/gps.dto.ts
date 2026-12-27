import {
  IsBoolean,
  IsLatitude,
  IsLongitude,
  IsOptional,
  IsString,
  ValidateIf,
} from 'class-validator';

/**
 * A phone position sent with a step or during a mission
 * (docs/feature-requests/driver-gps-tracking.md): both coordinates or none.
 */
export class GpsPointDto {
  @ValidateIf((o: GpsPointDto) => o.lat !== undefined || o.lng !== undefined)
  @IsLatitude()
  lat?: number;

  @ValidateIf((o: GpsPointDto) => o.lat !== undefined || o.lng !== undefined)
  @IsLongitude()
  lng?: number;
}

/** A position from the driver app; `locationOff` when the phone refuses location. */
export class DriverPositionDto extends GpsPointDto {
  @IsOptional()
  @IsBoolean()
  locationOff?: boolean;
}

/** A step tapped on the partner chauffeur page. */
export class ChauffeurStepDto extends GpsPointDto {
  @IsOptional()
  @IsString()
  step?: string;
}
