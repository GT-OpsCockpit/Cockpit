import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service';

export interface AuthenticatedDriver {
  id: string;
  sessionId: string;
}

type DriverRequest = Request & { driver?: AuthenticatedDriver };

/**
 * Lets through a driver app call carrying a live session token
 * (`Authorization: Bearer …`) of a driver who is still active. Separate from
 * staff sign-in: a staff cookie opens nothing here, and a driver token opens
 * nothing behind SessionAuthGuard.
 */
@Injectable()
export class DriverSessionGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<DriverRequest>();
    const token = /^Bearer (\S+)$/.exec(
      request.headers.authorization ?? '',
    )?.[1];
    if (!token) throw new UnauthorizedException('Sign-in required');

    const session = await this.prisma.driverSession.findUnique({
      where: { id: token },
      include: { driver: { select: { active: true } } },
    });
    if (!session || session.expiresAt < new Date()) {
      throw new UnauthorizedException('Session expired');
    }
    if (!session.driver.active) {
      throw new UnauthorizedException('Account deactivated');
    }
    request.driver = { id: session.driverId, sessionId: session.id };
    return true;
  }
}

/** The driver DriverSessionGuard let through. */
export const CurrentDriver = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedDriver =>
    ctx.switchToHttp().getRequest<DriverRequest>().driver!,
);
