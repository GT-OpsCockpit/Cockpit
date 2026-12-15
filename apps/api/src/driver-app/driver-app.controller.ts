import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { Public } from '../common/decorators/public.decorator';
import { TripsService } from '../trips/trips.service';
import { PublicTripEntity } from '../trips/dto/public-trip.entity';
import { DriverAuthService } from './driver-auth.service';
import { CurrentDriver, DriverSessionGuard } from './driver-session.guard';
import type { AuthenticatedDriver } from './driver-session.guard';
import {
  DriverRequestCodeDto,
  DriverRequestCodeResultEntity,
  DriverSignInEntity,
  DriverVerifyDto,
} from './dto/driver-auth.dto';

// @Public() takes these routes out of staff sign-in (SessionAuthGuard); the
// ones that need a signed-in driver use DriverSessionGuard instead.

@Public()
@Controller('driver-auth')
export class DriverAuthController {
  constructor(private readonly driverAuth: DriverAuthService) {}

  @Post('request-code')
  requestCode(
    @Body() dto: DriverRequestCodeDto,
  ): Promise<DriverRequestCodeResultEntity> {
    return this.driverAuth.requestCode(dto.email);
  }

  @Post('verify')
  verify(@Body() dto: DriverVerifyDto): Promise<DriverSignInEntity> {
    return this.driverAuth.verify(dto.email, dto.code);
  }

  @UseGuards(DriverSessionGuard)
  @Post('logout')
  logout(@CurrentDriver() driver: AuthenticatedDriver): Promise<void> {
    return this.driverAuth.logout(driver.sessionId);
  }
}

@Public()
@UseGuards(DriverSessionGuard)
@Controller('driver-app')
export class DriverAppController {
  constructor(private readonly trips: TripsService) {}

  @Get('trips')
  myTrips(
    @CurrentDriver() driver: AuthenticatedDriver,
  ): Promise<PublicTripEntity[]> {
    return this.trips.listForDriver(driver.id);
  }
}
