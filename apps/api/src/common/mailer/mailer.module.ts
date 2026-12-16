import { Module } from '@nestjs/common';
import { PartnerMailerService } from './partner-mailer.service';
import { BrandController } from './brand.controller';

@Module({
  controllers: [BrandController],
  providers: [PartnerMailerService],
  exports: [PartnerMailerService],
})
export class MailerModule {}
