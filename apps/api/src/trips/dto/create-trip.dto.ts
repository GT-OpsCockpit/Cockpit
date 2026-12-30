import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { STICKER_MAX_LENGTH } from '@cockpit/shared';
import { Service, Billing } from '../../../generated/prisma/enums';
import {
  IsCountryCode,
  IsEmailFormat,
  IsPhone,
} from '../../common/validators/contact.validators';

import { TripExtraDto } from './trip-extra.dto';

export class CreateTripDto {
  @IsCountryCode()
  countryCode: string;

  @IsOptional()
  @IsString()
  area?: string;

  @IsDateString()
  pickupAt: string;

  @IsString()
  pickupLocation: string;

  @IsOptional()
  @IsString()
  dropoffLocation?: string;

  @IsEnum(Service)
  service: Service;

  @IsOptional()
  @IsNumber()
  hours?: number;

  @IsOptional()
  @IsString()
  instructions?: string;

  @IsString()
  clientRef: string;

  /** One of that client's events. On an update: left out, unchanged; empty, taken out of it. */
  @IsOptional()
  @IsString()
  eventRef?: string;

  @IsString()
  @MinLength(1)
  passengerName: string;

  /** What is stuck on the car, for the agency following it. Kept for an event's booking only. */
  @IsOptional()
  @IsString()
  @MaxLength(STICKER_MAX_LENGTH)
  sticker?: string;

  @IsOptional()
  @IsString()
  pocName?: string;

  @IsOptional()
  @IsPhone()
  pocPhone?: string;

  /** Email of the contact picked as POC: they get the client emails too. */
  @IsOptional()
  @IsEmailFormat()
  pocEmail?: string;

  /** WhatsApp updates to the on-site POC — off unless sent as true. */
  @IsOptional()
  @IsBoolean()
  tracking?: boolean;

  /** Confirmation / update / cancellation emails to the client's main email and the picked POC, with the secure tracking link. */
  @IsOptional()
  @IsBoolean()
  emailConfirmation?: boolean;

  @IsOptional()
  @IsInt()
  paxCount?: number;

  /** VehicleType NAME (not id/ref). */
  @IsOptional()
  @IsString()
  vehicleType?: string;

  @IsOptional()
  @IsString()
  fleetRegNbr?: string;

  @IsOptional()
  @IsNumber()
  priceEur?: number;

  /** The client price carries no VAT (CGI art. 259 A, 4°): shown as is, never split net / VAT. */
  @IsOptional()
  @IsBoolean()
  noVat?: boolean;

  /** priceEur is entered excluding VAT. Omitted on create = true; on update the stored value is kept. */
  @IsOptional()
  @IsBoolean()
  priceExVat?: boolean;

  @IsOptional()
  @IsNumber()
  partnerRateEur?: number;

  /** The whole set of extras, in order. Left out on an update = unchanged; [] = none. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => TripExtraDto)
  extras?: TripExtraDto[];

  /** The partner rate is gross (incl. VAT) rather than net. */
  @IsOptional()
  @IsBoolean()
  partnerRateIncVat?: boolean;

  @IsOptional()
  @IsString()
  driverRef?: string;

  @IsOptional()
  @IsEnum(Billing)
  billing?: Billing;

  @IsOptional()
  @IsString()
  flightNumber?: string;

  @IsOptional()
  @IsInt()
  @Min(0, { message: 'Buffer time cannot be negative.' })
  bufferTime?: number;

  @IsOptional()
  @IsString()
  fboAddress?: string;

  @IsOptional()
  @IsString()
  tailNbr?: string;

  /** Name to write on the pickup sign — the attached file is uploaded separately. */
  @IsOptional()
  @IsString()
  nameboard?: string;

  /** The VIP Meet & Greet provider booked for this trip, when one is registered for its airport. */
  @IsOptional()
  @IsString()
  vipProviderId?: string;

  /** Number of bags — required with a VIP M&G service. */
  @IsOptional()
  @IsInt()
  @Min(0)
  luggageCount?: number;

  @IsOptional()
  @IsString()
  trainNumber?: string;

  @IsOptional()
  @IsString()
  trainObservation?: string;

  @IsOptional()
  @IsString()
  pickupIata?: string;

  @IsOptional()
  @IsString()
  dropoffIata?: string;

  /**
   * IANA zone the client read the typed date/time in to build `pickupAt`
   * (geocoded from the pickup address). Optional: falls back to the country's
   * default timezone, which is all the legacy ever had.
   */
  @IsOptional()
  @IsString()
  pickupTimezone?: string;

  @IsOptional()
  @IsBoolean()
  subContractor?: boolean;

  @IsOptional()
  @IsString()
  partnerRef?: string;

  /**
   * A Partner company to farm the job out to with no specific driver of
   * theirs picked yet — the "partenaire sans driver" case. Mutually
   * exclusive with `partnerRef` above (TripsService rejects both being set):
   * one names a driver on that company's roster, this names the company
   * itself with nobody named on file.
   */
  @IsOptional()
  @IsString()
  directPartnerRef?: string;

  /** Manual ref override — 409 if it already exists. */
  @IsOptional()
  @IsString()
  ref?: string;
}
