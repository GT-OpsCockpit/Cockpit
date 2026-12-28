import {
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomBytes } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { EnvironmentVariables } from '../config/env.validation';
import { OtpMailerService } from '../auth/otp-mailer.service';
import { checkOtp, devOtpAllowed, newOtp } from '../auth/otp';
import {
  DriverRequestCodeResultEntity,
  DriverSignInEntity,
} from './dto/driver-auth.dto';

const HOUR_MS = 60 * 60 * 1000;
/** With no password in front of the code, this caps how often it can be guessed. */
const MAX_CODES_PER_HOUR = 3;
/** Wrong tries before a code is retired (staff sign-in allows 5). */
const OTP_MAX_ATTEMPTS = 3;
/** Drivers stay signed in on their phone; deactivating them cuts access at once. */
const SESSION_TTL_MS = 90 * 24 * HOUR_MS;

/** Driver app sign-in — docs/feature-requests/driver-app-sign-in.md. */
@Injectable()
export class DriverAuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<EnvironmentVariables, true>,
    private readonly mailer: OtpMailerService,
  ) {}

  /** The one active driver with this email (typed by hand over time: any case). */
  private async findDriver(email: string) {
    const drivers = await this.prisma.driver.findMany({
      where: { active: true, email: { equals: email, mode: 'insensitive' } },
    });
    if (drivers.length > 1) {
      throw new ConflictException(
        'Several drivers share this email address. Contact dispatch.',
      );
    }
    return drivers[0] ?? null;
  }

  async requestCode(email: string): Promise<DriverRequestCodeResultEntity> {
    const driver = await this.findDriver(email);
    if (!driver) {
      throw new NotFoundException(
        'No active driver with this email address. Contact dispatch.',
      );
    }

    const hourAgo = new Date(Date.now() - HOUR_MS);
    await this.prisma.driverOtpCode.deleteMany({
      where: { driverId: driver.id, createdAt: { lt: hourAgo } },
    });
    const recent = await this.prisma.driverOtpCode.count({
      where: { driverId: driver.id },
    });
    if (recent >= MAX_CODES_PER_HOUR) {
      throw new HttpException(
        'Too many codes asked for. Try again in an hour.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const { code, codeHash, expiresAt } = await newOtp();
    await this.prisma.driverOtpCode.create({
      data: { driverId: driver.id, codeHash, expiresAt },
    });

    if (this.mailer.isConfigured) {
      await this.mailer.sendOtp(email, code);
      return {};
    }
    if (devOtpAllowed(this.config)) return { devCode: code };
    throw new InternalServerErrorException(
      'Email delivery is not configured (SMTP_HOST missing) and AUTH_DEV_OTP is disabled',
    );
  }

  async verify(
    email: string,
    code: string,
    viaLink = false,
  ): Promise<DriverSignInEntity> {
    const driver = await this.findDriver(email);
    if (!driver) throw new UnauthorizedException('Invalid code');

    const otp = await this.prisma.driverOtpCode.findFirst({
      where: { driverId: driver.id },
      orderBy: { createdAt: 'desc' },
    });
    await checkOtp(otp, code, {
      maxAttempts: OTP_MAX_ATTEMPTS,
      countFailure: () =>
        this.prisma.driverOtpCode.update({
          where: { id: otp!.id },
          data: { attempts: { increment: 1 } },
        }),
      // Expired, not deleted: the row still counts towards the hourly limit.
      retire: () =>
        this.prisma.driverOtpCode.update({
          where: { id: otp!.id },
          data: { expiresAt: new Date() },
        }),
    });

    await this.prisma.driverOtpCode.deleteMany({
      where: { driverId: driver.id },
    });
    const session = await this.prisma.driverSession.create({
      data: {
        id: randomBytes(32).toString('base64url'),
        driverId: driver.id,
        viaLink,
        expiresAt: new Date(Date.now() + SESSION_TTL_MS),
      },
    });
    return {
      token: session.id,
      driver: {
        id: driver.id,
        ref: driver.ref,
        firstName: driver.firstName ?? '',
        lastName: driver.lastName ?? '',
        email: driver.email ?? email,
      },
    };
  }

  async logout(sessionId: string): Promise<void> {
    await this.prisma.driverSession.deleteMany({ where: { id: sessionId } });
  }
}
