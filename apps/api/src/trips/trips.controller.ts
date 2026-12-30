import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { TripsService } from './trips.service';
import {
  TripEntity,
  CreatedTripEntity,
  UpdateTripResponseEntity,
  CancelAssignmentResponseEntity,
  TripActionResponseEntity,
} from './dto/trip.entity';
import { PublicTripActionResponseEntity } from './dto/public-trip.entity';
import { CreateTripDto } from './dto/create-trip.dto';
import { UpdateTripDto } from './dto/update-trip.dto';
import { AssignTripDto } from './dto/assign-trip.dto';
import { CancelAssignmentDto } from './dto/cancel-assignment.dto';
import { NotifyStepDto } from './dto/notify-step.dto';
import { PositionEntity } from './dto/live-map.entity';
import { CompleteSubcontractDto } from './dto/complete-subcontract.dto';
import { ListTripsQueryDto } from './dto/list-trips-query.dto';
import {
  TripFilterValuesEntity,
  TripFilterValuesQueryDto,
} from './dto/trip-filter-values.dto';
import { Public } from '../common/decorators/public.decorator';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../common/guards/session-auth.guard';
import {
  CurrentDriver,
  DriverSessionGuard,
} from '../driver-app/driver-session.guard';
import type { AuthenticatedDriver } from '../driver-app/driver-session.guard';
import {
  nameboardMulterOptions,
  type UploadedNameboard,
} from './nameboard-upload.config';
import { SubcontractEmailQueryDto } from './dto/subcontract-email-query.dto';
import {
  SubcontractEmailEntity,
  SubcontractEmailSentEntity,
} from './dto/subcontract-email.entity';
import {
  DispatchDriverDto,
  DispatchDriverQueryDto,
} from './dto/dispatch-driver.dto';
import { SendSubcontractEmailDto } from './dto/send-subcontract-email.dto';
import { SendVipCancellationDto } from './dto/send-vip-cancellation.dto';
import { SendVipEmailDto } from './dto/send-vip-email.dto';
import { VipEmailEntity, VipEmailSentEntity } from './dto/vip-email.entity';
import { ClientTrackTokenEntity } from './dto/client-track.entity';

@Controller('trips')
export class TripsController {
  constructor(private readonly tripsService: TripsService) {}

  @Get()
  list(@Query() query: ListTripsQueryDto): Promise<TripEntity[]> {
    return this.tripsService.list(query);
  }

  @Get('filter-values')
  filterValues(
    @Query() query: TripFilterValuesQueryDto,
  ): Promise<TripFilterValuesEntity> {
    return this.tripsService.filterValues(query);
  }

  @Post()
  create(@Body() dto: CreateTripDto): Promise<CreatedTripEntity> {
    return this.tripsService.create(dto);
  }

  @Put(':ref')
  update(
    @Param('ref') ref: string,
    @Body() dto: UpdateTripDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<UpdateTripResponseEntity> {
    return this.tripsService.update(ref, dto, user);
  }

  // Lightweight counterpart to update() (PUT) above — the Planning Gantt's
  // drag&drop patches only driverRef/fleetRegNbr, not the whole booking form.
  // The draft to review, not a send — see TripsService.subcontractEmail.
  @Get(':ref/subcontract-email')
  subcontractEmail(
    @Param('ref') ref: string,
    @Query() query: SubcontractEmailQueryDto,
  ): Promise<SubcontractEmailEntity> {
    return this.tripsService.subcontractEmail(ref, query);
  }

  // The real send behind the preview above's "Send" button — always an
  // explicit dispatcher action, never automatic. See TripsService.sendSubcontractEmail.
  @Post(':ref/subcontract-email')
  sendSubcontractEmail(
    @Param('ref') ref: string,
    @Body() dto: SendSubcontractEmailDto,
  ): Promise<SubcontractEmailSentEntity> {
    return this.tripsService.sendSubcontractEmail(ref, dto);
  }

  // The request to the booking's VIP Meet & Greet company: the draft to review,
  // then the real send (welcome board attached) — never automatic.
  @Get(':ref/vip-email')
  vipEmail(@Param('ref') ref: string): Promise<VipEmailEntity> {
    return this.tripsService.vipEmail(ref);
  }

  @Post(':ref/vip-email')
  sendVipEmail(
    @Param('ref') ref: string,
    @Body() dto: SendVipEmailDto,
  ): Promise<VipEmailSentEntity> {
    return this.tripsService.sendVipEmail(ref, dto);
  }

  // The Meet & Greet was taken off the booking: the reviewed cancellation.
  @Post(':ref/vip-cancellation')
  sendVipCancellation(
    @Param('ref') ref: string,
    @Body() dto: SendVipCancellationDto,
  ): Promise<VipEmailSentEntity> {
    return this.tripsService.sendVipCancellation(ref, dto);
  }

  @Patch(':ref/assign')
  assign(
    @Param('ref') ref: string,
    @Body() dto: AssignTripDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<UpdateTripResponseEntity> {
    return this.tripsService.assign(ref, dto, user);
  }

  // Unlike update() above, cancellation is gated unconditionally — every
  // caller needs trip:cancel, no business-rule exception (see
  // docs/agents/permissions.md).
  @RequirePermission('trip:cancel')
  @Post(':ref/cancel-assignment')
  cancelAssignment(
    @Param('ref') ref: string,
    @Body() dto: CancelAssignmentDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<CancelAssignmentResponseEntity> {
    return this.tripsService.cancelAssignment(ref, dto, user);
  }

  // The client's tracking link, for the Bookings board's ref: created on first
  // need, without emailing anyone (ref-opens-client-tracking.md).
  @Post(':ref/client-track-token')
  clientTrackToken(@Param('ref') ref: string): Promise<ClientTrackTokenEntity> {
    return this.tripsService.clientTrackToken(ref);
  }

  @Post(':ref/advance-step')
  advanceStep(@Param('ref') ref: string): Promise<TripActionResponseEntity> {
    return this.tripsService.advanceStep(ref);
  }

  @RequirePermission('trip:complete-subcontract')
  @Post(':ref/complete-subcontract')
  completeSubcontract(
    @Param('ref') ref: string,
    @Body() dto: CompleteSubcontractDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<TripActionResponseEntity> {
    return this.tripsService.completeSubcontract(ref, dto.password, user);
  }

  /** A step validated by the trip's driver, from the app or their link. */
  @Public()
  @UseGuards(DriverSessionGuard)
  @Post(':ref/notify')
  notify(
    @CurrentDriver() driver: AuthenticatedDriver,
    @Param('ref') ref: string,
    @Body() dto: NotifyStepDto,
  ): Promise<PublicTripActionResponseEntity> {
    return this.tripsService.notifyAsDriver(driver.id, ref, dto.step, dto);
  }

  /** The driver's trail during the mission (positions kept 30 days). */
  @Get(':ref/positions')
  positions(@Param('ref') ref: string): Promise<PositionEntity[]> {
    return this.tripsService.trail(ref);
  }

  // The own driver's counterpart of subcontract-email: review, then send.
  @Get(':ref/dispatch-driver')
  driverEmail(
    @Param('ref') ref: string,
    @Query() query: DispatchDriverQueryDto,
  ): Promise<SubcontractEmailEntity> {
    return this.tripsService.driverEmail(ref, query.kind);
  }

  @Post(':ref/dispatch-driver')
  dispatchDriver(
    @Param('ref') ref: string,
    @Body() dto: DispatchDriverDto,
  ): Promise<TripEntity> {
    return this.tripsService.dispatchDriver(ref, dto);
  }

  // File upload (multipart) endpoint — not a good REST-codegen candidate
  // (orval/OpenAPI don't model `multipart/form-data` + Multer well), left
  // without an explicit return-type annotation by design.
  @Post(':ref/nameboard')
  @UseInterceptors(FileInterceptor('file', nameboardMulterOptions))
  uploadNameboard(
    @Param('ref') ref: string,
    @UploadedFile() file?: UploadedNameboard,
  ) {
    if (!file) throw new BadRequestException('file is required');
    return this.tripsService.setNameboard(ref, file);
  }
}
