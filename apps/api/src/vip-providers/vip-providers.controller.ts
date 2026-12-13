import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { VipProvidersService } from './vip-providers.service';
import { CreateVipProviderDto } from './dto/create-vip-provider.dto';
import { UpdateVipProviderDto } from './dto/update-vip-provider.dto';
import { ListVipProvidersQueryDto } from './dto/list-vip-providers-query.dto';
import { VipAirportEntity, VipProviderEntity } from './dto/vip-provider.entity';
import { OkResponseEntity } from '../common/dto/ok-response.entity';
import { RequirePermission } from '../common/decorators/require-permission.decorator';

@Controller('vip-providers')
export class VipProvidersController {
  constructor(private readonly vipProviders: VipProvidersService) {}

  @Get('airports')
  airports(): VipAirportEntity[] {
    return this.vipProviders.airports();
  }

  @Get()
  list(@Query() query: ListVipProvidersQueryDto): Promise<VipProviderEntity[]> {
    return this.vipProviders.list(query);
  }

  @Post()
  create(@Body() dto: CreateVipProviderDto): Promise<VipProviderEntity> {
    return this.vipProviders.create(dto);
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateVipProviderDto,
  ): Promise<VipProviderEntity> {
    return this.vipProviders.update(id, dto);
  }

  @RequirePermission('record:delete')
  @Delete(':id')
  delete(@Param('id') id: string): Promise<OkResponseEntity> {
    return this.vipProviders.delete(id);
  }
}
