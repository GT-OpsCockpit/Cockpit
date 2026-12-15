import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { TripsModule } from '../trips/trips.module';
import {
  DriverAppController,
  DriverAuthController,
} from './driver-app.controller';
import { DriverAuthService } from './driver-auth.service';
import { DriverSessionGuard } from './driver-session.guard';

/** API of the driver app (separate repository, Cockpit-Driver). */
@Module({
  imports: [AuthModule, TripsModule],
  controllers: [DriverAuthController, DriverAppController],
  providers: [DriverAuthService, DriverSessionGuard],
})
export class DriverAppModule {}
