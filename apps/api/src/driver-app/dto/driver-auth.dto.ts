import { IsBoolean, IsOptional, Matches } from 'class-validator';
import { IsEmailFormat } from '../../common/validators/contact.validators';

export class DriverRequestCodeDto {
  /** Trimmed and lower-cased, as driver emails are stored. */
  @IsEmailFormat()
  email: string;
}

export class DriverVerifyDto {
  @IsEmailFormat()
  email: string;

  @Matches(/^\d{6}$/, { message: 'code must be a 6-digit string' })
  code: string;

  /** Signing in on the web link (/driver/:ref) rather than in the app, which sends positions. */
  @IsOptional()
  @IsBoolean()
  viaLink?: boolean;
}

/** `devCode` only when AUTH_DEV_OTP is on outside production, as for staff sign-in. */
export class DriverRequestCodeResultEntity {
  devCode?: string;
}

export class SignedInDriverEntity {
  id: string;
  ref: string;
  firstName: string;
  lastName: string;
  email: string;
}

export class DriverSignInEntity {
  /** Bearer token the app keeps and sends on every call. */
  token: string;
  driver: SignedInDriverEntity;
}
