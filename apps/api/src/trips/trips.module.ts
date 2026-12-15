import { GeoModule } from '../geo/geo.module';
import { Module } from '@nestjs/common';
import { TripsController } from './trips.controller';
import { TripsService } from './trips.service';
import { TripRefService } from './trip-ref.service';
import { NotificationsModule } from '../notifications/notifications.module';
import { RealtimeModule } from '../realtime/realtime.module';
import { CompanyModule } from '../company/company.module';
import { StorageModule } from '../common/storage/storage.module';
import { NameboardController } from './nameboard.controller';
import {
  ChauffeurTrackingController,
  PartnerLinksController,
  VipLinksController,
} from './partner-links.controller';
import { MailerModule } from '../common/mailer/mailer.module';
import { ClientTrackController } from './client-track.controller';

@Module({
  imports: [
    NotificationsModule,
    RealtimeModule,
    CompanyModule,
    StorageModule,
    MailerModule,
    GeoModule,
  ],
  controllers: [
    TripsController,
    NameboardController,
    PartnerLinksController,
    VipLinksController,
    ChauffeurTrackingController,
    ClientTrackController,
  ],
  providers: [TripsService, TripRefService],
  exports: [TripsService],
})
export class TripsModule {}
