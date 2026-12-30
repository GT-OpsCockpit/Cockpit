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
import { ClientEventsService } from './client-events.service';
import {
  CreateClientEventDto,
  UpdateClientEventDto,
} from './dto/create-client-event.dto';
import { ListClientEventsQueryDto } from './dto/list-client-events-query.dto';
import {
  ClientEventEntity,
  ClientEventListEntity,
  ClientEventOverviewEntity,
} from './dto/client-event.entity';
import { ReactivateDto } from './dto/reactivate.dto';
import { ReactivateResponseEntity } from './dto/reactivate-response.entity';
import { ReactivationCandidatesEntity } from './dto/reactivation-candidates.entity';
import { OkResponseEntity } from '../common/dto/ok-response.entity';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../common/guards/session-auth.guard';

/** Not `/events`: that one is the live update stream (RealtimeController). */
@Controller('client-events')
export class ClientEventsController {
  constructor(private readonly clientEvents: ClientEventsService) {}

  @Get()
  list(
    @Query() query: ListClientEventsQueryDto,
  ): Promise<ClientEventListEntity> {
    return this.clientEvents.list(query);
  }

  @Post()
  create(
    @Body() dto: CreateClientEventDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<ClientEventEntity> {
    return this.clientEvents.create(dto, user);
  }

  @Put(':ref')
  update(
    @Param('ref') ref: string,
    @Body() dto: UpdateClientEventDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<ClientEventEntity> {
    return this.clientEvents.update(ref, dto, user);
  }

  @RequirePermission('record:delete')
  @Delete(':ref')
  delete(@Param('ref') ref: string): Promise<OkResponseEntity> {
    return this.clientEvents.delete(ref);
  }

  @Get(':ref/overview')
  overview(@Param('ref') ref: string): Promise<ClientEventOverviewEntity> {
    return this.clientEvents.overview(ref);
  }

  @Post(':ref/validate')
  validate(@Param('ref') ref: string): Promise<ClientEventEntity> {
    return this.clientEvents.validate(ref);
  }

  @Post(':ref/reopen')
  reopen(@Param('ref') ref: string): Promise<ClientEventEntity> {
    return this.clientEvents.reopen(ref);
  }

  // Offered right after an event is created: the crew already set up at one of
  // its places under a previous one (offerEventReactivation, common.js:3912).
  @Get(':ref/reactivation-candidates')
  listReactivationCandidates(
    @Param('ref') ref: string,
  ): Promise<ReactivationCandidatesEntity> {
    return this.clientEvents.listReactivationCandidates(ref);
  }

  @Post(':ref/reactivate')
  reactivate(
    @Param('ref') ref: string,
    @Body() dto: ReactivateDto,
  ): Promise<ReactivateResponseEntity> {
    return this.clientEvents.reactivate(ref, dto);
  }
}
