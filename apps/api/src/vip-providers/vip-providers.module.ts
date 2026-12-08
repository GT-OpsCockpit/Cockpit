import { Module } from '@nestjs/common';
import { VipProvidersController } from './vip-providers.controller';
import { VipProvidersService } from './vip-providers.service';

@Module({
  controllers: [VipProvidersController],
  providers: [VipProvidersService],
})
export class VipProvidersModule {}
