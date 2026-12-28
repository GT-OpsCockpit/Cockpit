import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { DriverPositionDto } from '../trips/dto/gps.dto';
import { PositionTrackingEntity } from '../trips/dto/live-map.entity';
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
    return this.driverAuth.verify(dto.email, dto.code, dto.viaLink);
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

  /** One trip, for the driver's link (/driver/:ref) once signed in. */
  @Get('trips/:ref')
  myTrip(
    @CurrentDriver() driver: AuthenticatedDriver,
    @Param('ref') ref: string,
  ): Promise<PublicTripEntity> {
    return this.trips.getForDriver(driver.id, ref);
  }

  /** The phone's position during a mission; `tracking: false` tells the app to stop. */
  @Post('trips/:ref/position')
  position(
    @CurrentDriver() driver: AuthenticatedDriver,
    @Param('ref') ref: string,
    @Body() dto: DriverPositionDto,
  ): Promise<PositionTrackingEntity> {
    return this.trips.appPosition(driver.id, ref, dto);
  }
}
