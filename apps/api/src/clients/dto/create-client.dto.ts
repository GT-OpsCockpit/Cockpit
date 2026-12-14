import {
  IsDateString,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { CUSTOMER_TYPES } from '@cockpit/shared';
import { ClientType, Billing } from '../../../generated/prisma/enums';
import {
  IsClearableEmail,
  IsCountryCode,
  IsEmailFormat,
  IsPhone,
} from '../../common/validators/contact.validators';

export class CreateClientDto {
  @IsEnum(ClientType)
  clientType: ClientType;

  @IsOptional()
  @IsString()
  contactFirstName?: string;

  @IsOptional()
  @IsString()
  contactLastName?: string;

  @IsOptional()
  @IsString()
  company?: string;

  /**
   * The account's short form, shown in the "Cust / Pax" column of Bookings,
   * Planning and Events. Capped at four the way the legacy capped it — beyond
   * that it stops fitting the column it exists for (clients.html:500-510,
   * which highlighted the field and disabled Create).
   */
  @IsOptional()
  @IsString()
  @MaxLength(4)
  acronym?: string;

  @IsOptional()
  @IsString()
  refPoOther?: string;

  /**
   * Kind of customer, beside the account type (MICE, DMC, Private Jet
   * Company, Airline…): one list for every account type. An empty string
   * clears it.
   */
  @IsOptional()
  @IsIn(['', ...CUSTOMER_TYPES])
  customerType?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsString()
  postalCode?: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsCountryCode()
  countryCode?: string;

  @IsOptional()
  @IsString()
  vatNumber?: string;

  @IsOptional()
  @IsClearableEmail()
  email?: string;

  /** Where the invoices go, when not to the main email. Never used for bookings. */
  @IsOptional()
  @IsClearableEmail()
  accountingEmail?: string;

  @IsOptional()
  @IsEnum(Billing)
  billing?: Billing;

  @IsOptional()
  @IsString()
  pocName?: string;

  @IsOptional()
  @IsPhone()
  pocPhone?: string;

  @IsOptional()
  @IsEmailFormat()
  pocEmail?: string;

  @IsOptional()
  @IsCountryCode()
  eventCountry?: string;

  @IsOptional()
  @IsString()
  eventArea?: string;

  @IsOptional()
  @IsDateString()
  eventStartDate?: string;

  @IsOptional()
  @IsDateString()
  eventEndDate?: string;
}
