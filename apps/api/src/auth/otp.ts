import {
  BadRequestException,
  HttpException,
  HttpStatus,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as argon2 from 'argon2';
import { randomInt } from 'node:crypto';
import { EnvironmentVariables } from '../config/env.validation';

// One-time sign-in codes, shared by staff sign-in (AuthService) and the driver
// app (DriverAuthService): same length and lifetime; each says how many tries.
const OTP_LENGTH = 6;
const OTP_TTL_MINUTES = 5;

/** A fresh code, and what to store for it (never the code itself). */
export async function newOtp(): Promise<{
  code: string;
  codeHash: string;
  expiresAt: Date;
}> {
  const code = randomInt(0, 1_000_000).toString().padStart(OTP_LENGTH, '0');
  return {
    code,
    codeHash: await argon2.hash(code),
    expiresAt: new Date(Date.now() + OTP_TTL_MINUTES * 60_000),
  };
}

/**
 * Whether the code may come back in the API response instead of by email:
 * only outside production, and only when AUTH_DEV_OTP says so.
 */
export function devOtpAllowed(
  config: ConfigService<EnvironmentVariables, true>,
): boolean {
  return (
    config.get('NODE_ENV', { infer: true }) !== 'production' &&
    config.get('AUTH_DEV_OTP', { infer: true }) === 'true'
  );
}

interface StoredOtp {
  codeHash: string;
  attempts: number;
  expiresAt: Date;
}

/**
 * Checks a typed code against the latest stored one; throws on anything but a
 * match. A wrong try is counted with `countFailure`; the last allowed failure
 * calls `retire` instead, so the code can't be used any more and the person
 * starts over (legacy: "please log in again").
 */
export async function checkOtp(
  otp: StoredOtp | null,
  code: string,
  actions: {
    maxAttempts: number;
    countFailure: () => Promise<unknown>;
    retire: () => Promise<unknown>;
  },
): Promise<void> {
  if (!otp || otp.expiresAt < new Date()) {
    throw new BadRequestException('No pending verification code');
  }
  if (await argon2.verify(otp.codeHash, code)) return;
  if (otp.attempts + 1 >= actions.maxAttempts) {
    await actions.retire();
    throw new HttpException(
      'Too many attempts, please log in again',
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
  await actions.countFailure();
  throw new UnauthorizedException('Invalid code');
}
