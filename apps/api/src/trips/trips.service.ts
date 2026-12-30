import { GeoService } from '../geo/geo.service';
import { COUNTRIES } from '../common/constants/countries';
import {
  VIP_FRENCH_VAT_RATE,
  vipRetailAmount,
  type VipRateForPrice,
} from './vip-price.util';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { DateTime } from 'luxon';
import { randomUUID } from 'node:crypto';
import { basename, extname } from 'node:path';
import { requireAdminPassword } from '../common/auth/admin-password';
import { PrismaService } from '../prisma/prisma.service';
import type { ClientEvent, Prisma } from '../../generated/prisma/client';
import type { AuthenticatedUser } from '../common/guards/session-auth.guard';
import { TripRefService } from './trip-ref.service';
import { NotificationsService } from '../notifications/notifications.service';
import { RealtimeService } from '../realtime/realtime.service';
import {
  NAMEBOARD_KEY_PREFIX,
  NAMEBOARD_URL_PREFIX,
  type UploadedNameboard,
} from './nameboard-upload.config';
import { StorageService } from '../common/storage/storage.service';
import { CompanyService } from '../company/company.service';
import { PartnerMailerService } from '../common/mailer/partner-mailer.service';
import { ConfigService } from '@nestjs/config';
import type { EnvironmentVariables } from '../config/env.validation';
import {
  buildAvailableMailto,
  buildDeclineMailto,
  buildPartnerEmailHtml,
  signPartnerLink,
  verifyPartnerLink,
} from './partner-link.util';
import { CHAUFFEUR_FLOW, type ChauffeurView } from './chauffeur-page.util';
import {
  buildCanceledSubcontractEmail,
  buildPartnerWhatsapp,
  buildSubcontractEmail,
  changedEmailLines,
  type TripForSubcontractEmail,
} from './subcontract-email.util';
import {
  buildVipCancellationEmail,
  buildVipEmail,
  vipDirection,
  vipDriverNote,
  vipFingerprint,
  vipNoteOf,
  withVipNote,
} from './vip-email.util';
import {
  buildVipEmailHtml,
  buildVipEmailText,
  vipValidationProblem,
} from './vip-link.util';
import { TripExtraDto } from './dto/trip-extra.dto';
import { SendVipCancellationDto } from './dto/send-vip-cancellation.dto';
import { SendVipEmailDto } from './dto/send-vip-email.dto';
import {
  VipCancellationEntity,
  VipEmailEntity,
  VipEmailSentEntity,
} from './dto/vip-email.entity';
import {
  SubcontractEmailKind,
  SubcontractEmailQueryDto,
} from './dto/subcontract-email-query.dto';
import {
  CancelNoticeEntity,
  SubcontractEmailEntity,
  SubcontractEmailSentEntity,
  WhatsappTargetEntity,
} from './dto/subcontract-email.entity';
import { SendSubcontractEmailDto } from './dto/send-subcontract-email.dto';
import { DispatchDriverDto } from './dto/dispatch-driver.dto';
import { compatibleFleetCategories } from '../common/constants/vehicle-compatibility';
import {
  fleetVehicleEffectivelyActiveFilter,
  todayUtcMidnight,
} from '../common/business/assignability';
import {
  decideAssignment,
  isPriceChange,
  refuseEditPermission,
  type EditRefusal,
  type TripBeforeEdit,
} from '../common/business/trip-assignment';
import {
  refuseIncompatibleFleetVehicle,
  resolveBookingFields,
  shouldHonourReservedVehicle,
} from '../common/business/booking-fields';
import { MESSAGES } from '../common/constants/messages';
import {
  clientDisplayName,
  driverDisplayName,
  driverLabel,
  currentStep,
  type DriverStep,
  TRIP_STEP_ORDER,
  isBeforeArrival,
  sameExtras,
  whatsappText,
} from '@cockpit/shared';
import {
  buildTripMessageContext,
  driverFingerprint,
  driverRelevantChange,
  pocRelevantChange,
  type TripForMessage,
} from './trip-message.util';
import {
  toCancelledTrip,
  toPublicTrip,
  type TripForPublicView,
} from './public-trip.mapper';
import { tripWindow } from './trip-window';
import {
  clientEta,
  resolveClientTimezone,
  type ClientEta,
} from './client-eta.util';
import {
  isTripCompleted,
  nextSubcontractStep,
  subcontractCompletionBlocker,
} from './trip-completion';
import { CreateTripDto } from './dto/create-trip.dto';
import { UpdateTripDto } from './dto/update-trip.dto';
import { AssignTripDto } from './dto/assign-trip.dto';
import { CancelAssignmentDto } from './dto/cancel-assignment.dto';
import type {
  TripFilterValuesEntity,
  TripFilterValuesQueryDto,
} from './dto/trip-filter-values.dto';
import { ListTripsQueryDto } from './dto/list-trips-query.dto';
import {
  CancellationFee,
  PositionSource,
  TripStepKind,
} from '../../generated/prisma/enums';
import { DriverPositionsService } from './driver-positions.service';
import { DriverPositionDto, GpsPointDto } from './dto/gps.dto';
import { PositionEntity, PositionTrackingEntity } from './dto/live-map.entity';
import {
  TripEntity,
  CreatedTripEntity,
  UpdateTripResponseEntity,
  CancelAssignmentResponseEntity,
  TripActionResponseEntity,
} from './dto/trip.entity';
import {
  PublicTripEntity,
  PublicTripActionResponseEntity,
} from './dto/public-trip.entity';
import {
  ClientTrackEntity,
  ClientTrackStatus,
  ClientTrackTokenEntity,
} from './dto/client-track.entity';
import {
  buildClientEmail,
  clientEmailAfterEdit,
  clientRecipients,
  clientTrackExpiresAt,
  ClientEmailKind,
  newClientRecipients,
  newClientTrackToken,
} from './client-confirmation.util';
import {
  estimatedEndAt,
  estimateInputsChanged,
  needsTravelTime,
} from './estimated-end.util';

/** How far back the driver app lists completed trips. */
const DRIVER_APP_HISTORY_MS = 30 * 24 * 60 * 60 * 1000;

const TRIP_INCLUDE = {
  client: true,
  event: true,
  driver: true,
  // Nests the real Partner (if any) this driver's roster belongs to, so
  // resolvePartnerEmail can prefer the company's own contact email over the
  // driver's — see Driver.partnerId's comment in schema.prisma.
  partner: { include: { partner: true } },
  // The Partner company itself, for a booking farmed out with no driver of
  // theirs picked (Trip.directPartnerId) — see the notifyDirectPartner* helpers.
  directPartner: true,
  vehicleType: true,
  fleetVehicle: { include: { category: true } },
  steps: true,
  extras: { include: { payout: true }, orderBy: { position: 'asc' } },
} as const;

type TripWithRelations = Prisma.TripGetPayload<{
  include: typeof TRIP_INCLUDE;
}>;

/** What telling someone they lost a job came to: what failed, and the WhatsApp left to send by hand. */
interface CancelOutcome {
  warning: string | null;
  notice: CancelNoticeEntity | null;
}
const NOBODY_TOLD: CancelOutcome = { warning: null, notice: null };

/** The job was sent to its driver, and is not over. */
const isSentAndLive = (steps: { step: TripStepKind }[]) =>
  steps.some((s) => s.step === TripStepKind.TRANSMITTED) &&
  !steps.some((s) => s.step === TripStepKind.DROPPED);

const FLEET_VEHICLE_INCLUDE = { category: true } as const;

type FleetVehicleWithCategory = Prisma.FleetVehicleGetPayload<{
  include: typeof FLEET_VEHICLE_INCLUDE;
}>;

// null = the step is recorded but sends nothing to the POC.
const STEP_MESSAGE_KEY: Record<
  DriverStep,
  'arrived' | 'onboard' | 'dropped' | null
> = {
  ACCEPTED: null,
  ENROUTE: null,
  ARRIVED: 'arrived',
  ONBOARD: 'onboard',
  DROPPED: 'dropped',
};

/** The stored booking, in the shape the assignment rules read it. */
function toBeforeEdit(trip: {
  pickupAt: Date;
  driverId: string | null;
  partnerId: string | null;
  directPartnerId: string | null;
  priceEur: Prisma.Decimal | null;
  partnerRateEur: Prisma.Decimal | null;
  noVat: boolean;
  priceExVat: boolean;
  pocName: string | null;
  pocPhone: string | null;
  steps: { step: TripStepKind }[];
  assignmentCancelled: boolean;
}): TripBeforeEdit {
  return {
    pickupAt: trip.pickupAt,
    driverId: trip.driverId,
    partnerId: trip.partnerId,
    directPartnerId: trip.directPartnerId,
    priceEur: trip.priceEur ? trip.priceEur.toNumber() : null,
    partnerRateEur: trip.partnerRateEur ? trip.partnerRateEur.toNumber() : null,
    noVat: trip.noVat,
    priceExVat: trip.priceExVat,
    pocName: trip.pocName,
    pocPhone: trip.pocPhone,
    steps: trip.steps,
    assignmentCancelled: trip.assignmentCancelled,
  };
}

/** The nested writes of a booking's extras, in the order they were entered. */
function extraRows(extras: TripExtraDto[] = []) {
  return extras.map(({ payout, ...line }, position) => ({
    ...line,
    position,
    ...(payout && { payout: { create: payout } }),
  }));
}

/** The HTTP status a refusal owes — the rules themselves stay transport-agnostic. */
function toException(refusal: EditRefusal) {
  return refusal.kind === 'forbidden'
    ? new ForbiddenException(refusal.message)
    : new BadRequestException(refusal.message);
}

/** Same page size as the filter bars' other pickers. */
const FILTER_VALUES_LIMIT = 20;

/** No VIP Meet & Greet company is expected any more: what was asked of it, and what it answered. */
const VIP_REQUEST_CLEARED = {
  vipEmailSentAt: null,
  vipConfirmedAt: null,
  vipMeetingPoint: null,
  vipContactPhone: null,
};

@Injectable()
export class TripsService {
  private readonly logger = new Logger(TripsService.name);
  /** A city's time zone, by "city|country": each lookup is a billed Google call. */
  private readonly cityZones = new Map<string, string>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly tripRef: TripRefService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeService,
    private readonly company: CompanyService,
    private readonly storage: StorageService,
    private readonly partnerMailer: PartnerMailerService,
    private readonly config: ConfigService<EnvironmentVariables, true>,
    private readonly geo: GeoService,
    private readonly positions: DriverPositionsService,
  ) {}

  list(query: ListTripsQueryDto): Promise<TripEntity[]> {
    return this.prisma.trip.findMany({
      where: tripWindow(query),
      include: TRIP_INCLUDE,
      orderBy: { pickupAt: 'asc' },
    });
  }

  /**
   * What the Passenger and Ref/PO filter boxes suggest: the values bookings
   * already hold, whatever their date. Ref/PO is a field of the account, so it
   * comes from the accounts those bookings belong to.
   */
  async filterValues({
    field,
    search,
    category,
  }: TripFilterValuesQueryDto): Promise<TripFilterValuesEntity> {
    const trips = tripWindow({ period: 'all', category, [field]: search });
    if (field === 'passenger') {
      const rows = await this.prisma.trip.groupBy({
        by: ['passengerName'],
        where: trips,
        orderBy: { _max: { pickupAt: 'desc' } },
        take: FILTER_VALUES_LIMIT,
      });
      return { values: rows.map((r) => r.passengerName) };
    }
    const rows = await this.prisma.client.groupBy({
      by: ['refPoOther'],
      where: { refPoOther: { not: null }, trips: { some: trips } },
      orderBy: { refPoOther: 'asc' },
      take: FILTER_VALUES_LIMIT,
    });
    return { values: rows.flatMap((r) => r.refPoOther ?? []) };
  }

  /**
   * The signed-in driver's own trip. Someone else's, a cancelled or an unknown
   * one all answer the same, so a ref tells nothing to who is not its driver.
   */
  private async driverTripOrThrow(driverId: string, ref: string) {
    const trip = await this.prisma.trip.findFirst({
      where: {
        ref,
        OR: [{ driverId }, { partnerId: driverId }],
        assignmentCancelled: false,
      },
      include: TRIP_INCLUDE,
    });
    if (!trip) throw new NotFoundException('Trip not found');
    return trip;
  }

  /** The driver link (/driver/:ref): opening it marks the trip Received. */
  async getForDriver(driverId: string, ref: string): Promise<PublicTripEntity> {
    const trip = await this.driverTripOrThrow(driverId, ref);
    const changed = await this.markReceived([trip]);
    return this.publicTrip(
      changed ? await this.findByRefOrThrow(ref) : trip,
      true,
    );
  }

  /**
   * The driver app's "My trips": the driver's own trips (in-house, or a
   * partner's driver on a sub-contract) once sent to them (Transmitted), not
   * cancelled, from 30 days back — marked Received now that the driver has
   * them in front of them, as opening the driver link does. Followed by the
   * cards of sent trips cancelled for today or tomorrow.
   * See docs/feature-requests/driver-app-sign-in.md.
   */
  async listForDriver(driverId: string): Promise<PublicTripEntity[]> {
    const query = {
      where: {
        OR: [{ driverId }, { partnerId: driverId }],
        assignmentCancelled: false,
        pickupAt: { gte: new Date(Date.now() - DRIVER_APP_HISTORY_MS) },
        steps: { some: { step: TripStepKind.TRANSMITTED } },
      },
      include: TRIP_INCLUDE,
      orderBy: { pickupAt: 'asc' as const },
    };
    let trips = await this.prisma.trip.findMany(query);
    if (await this.markReceived(trips)) {
      trips = await this.prisma.trip.findMany(query);
    }
    return [
      ...trips.map((trip) => this.publicTrip(trip, true)),
      ...(await this.cancelledForDriver(driverId)).map(toCancelledTrip),
    ];
  }

  /** Cards of trips cancelled after being sent to the driver, pickup today or tomorrow where the trip is. */
  private async cancelledForDriver(driverId: string) {
    const now = DateTime.now();
    // Every time zone's "today and tomorrow" falls inside this window.
    const cards = await this.prisma.cancelledTripCard.findMany({
      where: {
        driverId,
        pickupAt: { lt: now.plus({ days: 3 }).toJSDate() },
      },
      orderBy: { pickupAt: 'asc' },
    });
    return cards.filter((card) => {
      // UTC when the trip has no time zone, as in the WhatsApp messages.
      const zone = card.timezone ?? 'utc';
      const today = now.setZone(zone).startOf('day');
      const day = DateTime.fromJSDate(card.pickupAt)
        .setZone(zone)
        .startOf('day');
      const offset = day.diff(today, 'days').days;
      return offset === 0 || offset === 1;
    });
  }

  /**
   * Stamps Received (and Transmitted, if the trip skipped it) on the trips
   * the driver now has in front of them. Returns whether anything changed.
   */
  private async markReceived(
    trips: { id: string; ref: string; steps: { step: TripStepKind }[] }[],
  ): Promise<boolean> {
    const unseen = trips.filter(
      (t) => !t.steps.some((s) => s.step === TripStepKind.RECEIVED),
    );
    if (unseen.length === 0) return false;
    // skipDuplicates: two near-simultaneous opens of the driver link (React
    // StrictMode's double effect-invoke in dev reliably triggers this, and
    // nothing stops it happening for real with a flaky connection) can both
    // read "RECEIVED not yet present" and race to insert it — @@unique on
    // (tripId, step) then throws P2002 for the loser instead of the 200 it
    // should still get, since the desired end state (stamped) holds either
    // way.
    await this.prisma.tripStep.createMany({
      data: unseen.flatMap((t) => [
        ...(t.steps.some((s) => s.step === TripStepKind.TRANSMITTED)
          ? []
          : [{ tripId: t.id, step: TripStepKind.TRANSMITTED }]),
        { tripId: t.id, step: TripStepKind.RECEIVED },
      ]),
      skipDuplicates: true,
    });
    for (const t of unseen) this.realtime.emitTripChanged(t.ref);
    return true;
  }

  async create(dto: CreateTripDto): Promise<CreatedTripEntity> {
    const event = await this.eventForTrip(dto);
    const { data, client, driverId } = await this.resolveTripInputs(dto, {
      event,
    });

    if (dto.subContractor && dto.partnerRef && dto.directPartnerRef) {
      throw new BadRequestException(
        'A booking can be sub-contracted to a partner driver (partnerRef) or straight to the partner company (directPartnerRef), not both.',
      );
    }

    const partner =
      dto.subContractor && dto.partnerRef
        ? await this.prisma.driver.findUnique({
            where: { ref: dto.partnerRef },
          })
        : null;
    if (dto.subContractor && dto.partnerRef && !partner) {
      throw new BadRequestException(
        `partnerRef "${dto.partnerRef}" does not match an existing driver`,
      );
    }

    const directPartner =
      dto.subContractor && dto.directPartnerRef
        ? await this.prisma.partner.findUnique({
            where: { ref: dto.directPartnerRef },
          })
        : null;
    if (dto.subContractor && dto.directPartnerRef && !directPartner) {
      throw new BadRequestException(
        `directPartnerRef "${dto.directPartnerRef}" does not match an existing partner`,
      );
    }

    let ref = dto.ref;
    if (ref) {
      const existing = await this.prisma.trip.findUnique({ where: { ref } });
      if (existing)
        throw new ConflictException(`A trip with ref. ${ref} already exists`);
    } else {
      ref = await this.tripRef.generate(event?.ref ?? client.ref);
    }

    const locked = !!dto.subContractor && !partner;

    await this.prisma.trip.create({
      data: {
        ...data,
        ref,
        driverId,
        subContractor: !!dto.subContractor,
        partnerId: partner?.id ?? null,
        directPartnerId: directPartner?.id ?? null,
        dispatched: locked,
        extras: { create: extraRows(dto.extras) },
        steps: locked
          ? { create: [{ step: TripStepKind.TRANSMITTED }] }
          : undefined,
      },
    });

    await this.refreshEstimatedEnd(ref);
    const created = await this.findByRefOrThrow(ref);
    // A failed send never undoes the booking: the dispatcher is warned.
    const warnings: string[] = [];
    // The POC is told who their driver is as soon as one is assigned.
    if (driverId && created.tracking) {
      const failure = await this.messagePoc(created, 'assigned');
      if (failure) {
        warnings.push(
          `Booking saved, but the assignment WhatsApp message to the POC failed to send: ${failure}`,
        );
      }
    }
    // The client's confirmation goes out on save.
    if (created.emailConfirmation) {
      const failure = await this.emailClient(
        created,
        ClientEmailKind.CONFIRMED,
      );
      if (failure) warnings.push(`Booking saved, but ${failure}`);
    }
    // Nothing is emailed here: the partner is told through the review-then-send
    // dialog the form opens right after the save (subcontractEmail /
    // sendSubcontractEmail), never before the dispatcher has validated it.
    this.realtime.emitTripChanged(ref);
    return {
      ...(await this.findByRefOrThrow(ref)),
      notifyWarning: warnings.join(' ') || null,
    };
  }

  /** The event a booking is written under: one of its own client's, still open to new bookings. */
  private async eventForTrip(
    dto: { clientRef: string; eventRef?: string },
    before?: TripWithRelations,
  ): Promise<ClientEvent | null> {
    if (dto.eventRef === undefined) {
      return before && before.client.ref === dto.clientRef
        ? before.event
        : null;
    }
    if (!dto.eventRef) return null;
    const event = await this.prisma.clientEvent.findFirst({
      where: { ref: dto.eventRef, client: { ref: dto.clientRef } },
    });
    if (!event) {
      throw new BadRequestException(
        `eventRef "${dto.eventRef}" is not an event of this client`,
      );
    }
    if (event.validatedAt && event.id !== before?.eventId) {
      throw new BadRequestException(
        `Event "${event.name}" has been validated for invoicing: reopen it to add a booking.`,
      );
    }
    return event;
  }

  async update(
    ref: string,
    dto: UpdateTripDto,
    user: AuthenticatedUser,
  ): Promise<UpdateTripResponseEntity> {
    const trip = await this.findByRefOrThrow(ref);
    const now = new Date();
    const options = { now, pastEditAction: 'Editing' as const };
    const extrasChanged =
      dto.extras !== undefined && !sameExtras(trip.extras, dto.extras);

    // Asked before anything is resolved, so a dispatcher editing a past
    // booking is told they need the Admin role rather than which unrelated
    // field of their payload is also wrong. decideAssignment() asks again on
    // the full intent below.
    const denied = refuseEditPermission(
      toBeforeEdit(trip),
      {
        priceEur: dto.priceEur ?? null,
        partnerRateEur: dto.partnerRateEur ?? null,
        noVat: dto.noVat,
        priceExVat: dto.priceExVat,
        extrasChanged,
      },
      user,
      options,
    );
    if (denied) throw toException(denied);
    // Once a trip is finished or invoiced, changing a price is also behind the
    // admin's password, on top of the role. Before that it is a plain edit.
    if (
      isTripCompleted(trip) &&
      isPriceChange(toBeforeEdit(trip), {
        priceEur: dto.priceEur ?? null,
        partnerRateEur: dto.partnerRateEur ?? null,
        noVat: dto.noVat,
        priceExVat: dto.priceExVat,
        extrasChanged,
      })
    ) {
      await this.requireAdminPassword(user, dto.adminPassword);
    }

    const previousDriverId = trip.driverId;
    const previousPartnerId = trip.partnerId;
    const previousDirectPartnerId = trip.directPartnerId;

    const event = await this.eventForTrip(dto, trip);
    const { data, client, driverId } = await this.resolveTripInputs(dto, {
      event,
      previousDriverId,
      previousVip: {
        providerId: trip.vipProviderId,
        meetingPoint: trip.vipMeetingPoint,
        phone: trip.vipContactPhone,
        confirmed: !!trip.vipConfirmedAt,
      },
    });

    if (dto.subContractor && dto.partnerRef && dto.directPartnerRef) {
      throw new BadRequestException(
        'A booking can be sub-contracted to a partner driver (partnerRef) or straight to the partner company (directPartnerRef), not both.',
      );
    }

    let partnerId: string | null | undefined;
    if (dto.partnerRef !== undefined) {
      const partner = dto.partnerRef
        ? await this.prisma.driver.findUnique({
            where: { ref: dto.partnerRef },
          })
        : null;
      if (dto.partnerRef && !partner) {
        throw new BadRequestException(
          `partnerRef "${dto.partnerRef}" does not match an existing driver`,
        );
      }
      partnerId = partner?.id ?? null;
    }
    let directPartnerId: string | null | undefined;
    let directPartner: { id: string; email: string; ref: string } | null = null;
    if (dto.directPartnerRef !== undefined) {
      directPartner = dto.directPartnerRef
        ? await this.prisma.partner.findUnique({
            where: { ref: dto.directPartnerRef },
          })
        : null;
      if (dto.directPartnerRef && !directPartner) {
        throw new BadRequestException(
          `directPartnerRef "${dto.directPartnerRef}" does not match an existing partner`,
        );
      }
      directPartnerId = directPartner?.id ?? null;
    }
    // "Not sub-contracted" and "still has a partner" cannot both hold: the
    // Partner log would list the booking and its Bookings row would show the
    // partner as the driver. Un-ticking Sub-C is how a job is taken back
    // in-house, and the legacy client said so by sending an empty partnerRef
    // (quickUpdateTrip, common.js:2795-2802). Settled here so it holds whatever
    // the payload leaves out. Same rule for the direct-partner-company case.
    const finalPartnerId =
      dto.subContractor === false
        ? null
        : partnerId !== undefined
          ? partnerId
          : previousPartnerId;
    const finalDirectPartnerId =
      dto.subContractor === false
        ? null
        : directPartnerId !== undefined
          ? directPartnerId
          : previousDirectPartnerId;
    // A partner driver being (re)assigned takes over from a bare partner
    // company, and vice versa — the payload only ever names one of the two.
    const finalPartnerIdResolved =
      finalDirectPartnerId && partnerId === undefined ? null : finalPartnerId;
    const finalDirectPartnerIdResolved =
      finalPartnerIdResolved && directPartnerId === undefined
        ? null
        : finalDirectPartnerId;

    // Unticked, or handed to another VIP company: the one that was asked has to
    // hear it, and what it answered no longer stands.
    const vipLost =
      !!trip.vipProviderId && trip.vipProviderId !== data.vipProviderId;
    const vipCancellation =
      vipLost && trip.vipEmailSentAt && !trip.assignmentCancelled
        ? await this.vipCancellationDraft(trip)
        : null;

    const decision = decideAssignment(
      toBeforeEdit(trip),
      {
        driverId,
        partnerId: finalPartnerIdResolved,
        directPartnerId: finalDirectPartnerIdResolved,
        subContractor:
          dto.subContractor !== undefined
            ? dto.subContractor
            : trip.subContractor,
        tracking: data.tracking,
        priceEur: dto.priceEur ?? null,
        partnerRateEur: dto.partnerRateEur ?? null,
        extrasChanged,
        // Compared against what would actually be stored, since an omitted POC
        // falls back to the client account's (see resolveTripInputs).
        pocName: data.pocName,
        pocPhone: data.pocPhone,
        notifyPoc: !!dto.notifyDriver,
      },
      user,
      options,
    );
    if (decision.refusal) throw toException(decision.refusal);

    let newRef = trip.ref;
    if (client.id !== trip.clientId || data.eventId !== trip.eventId) {
      newRef = await this.tripRef.generate(event?.ref ?? client.ref);
      await this.tripRef.release(trip.ref);
    }

    await this.prisma.trip.update({
      where: { id: trip.id },
      data: {
        ...data,
        // An edit that doesn't state it keeps how this booking's price was entered.
        priceExVat: dto.priceExVat ?? trip.priceExVat,
        ref: newRef,
        driverId,
        ...(dto.subContractor !== undefined && {
          subContractor: dto.subContractor,
        }),
        // finalPartnerIdResolved already carries "unchanged" as the previous
        // value, so writing it unconditionally is the same edit — and it is
        // the one the sub-contract invariant above was applied to. Same for
        // finalDirectPartnerIdResolved, its bare-partner-company companion.
        partnerId: finalPartnerIdResolved,
        directPartnerId: finalDirectPartnerIdResolved,
        dispatched: decision.dispatched,
        ...(vipLost && VIP_REQUEST_CLEARED),
        ...(extrasChanged && {
          extras: { deleteMany: {}, create: extraRows(dto.extras) },
        }),
        ...(decision.reassigned && {
          assignmentCancelled: false,
          assignmentCancelledAt: null,
          cancellationFee: null,
        }),
      },
    });

    let full = await this.findByRefOrThrow(newRef);
    // Any change the driver would care about — a new driver/partner, a new
    // vehicle, or anything in the mission details — invalidates what they were
    // sent: the status goes back to the start and the job has to be sent again
    // and accepted again. Once the driver is in position (or beyond) the job is
    // under way, so only a change of driver/partner still restarts it.
    const detailsChanged =
      isBeforeArrival(trip) && driverRelevantChange(trip, full);
    const statusReset = decision.reassigned || detailsChanged;
    if (statusReset) {
      await this.prisma.tripStep.deleteMany({ where: { tripId: trip.id } });
    }
    // Edited after it was sent to the same partner: it reads "Updated - Send ?"
    // (red) until the updated email goes out, then "Sent" until they Confirm or
    // Decline. A new assignment or any reset also wipes a previous "Declined".
    const awaitingUpdateEmail =
      detailsChanged &&
      !decision.reassigned &&
      full.subContractor &&
      (!!full.partnerId || !!full.directPartnerId);
    if (
      statusReset &&
      (trip.partnerDeclinedAt ||
        trip.partnerUpdatePending ||
        awaitingUpdateEmail)
    ) {
      await this.prisma.trip.update({
        where: { id: trip.id },
        data: {
          partnerDeclinedAt: null,
          partnerUpdatePending: awaitingUpdateEmail,
        },
      });
    }
    if (decision.stampTransmitted) {
      await this.prisma.tripStep.create({
        data: { tripId: trip.id, step: TripStepKind.TRANSMITTED },
      });
    }

    let notifyWarning: string | null = null;
    // The POC hears about it too: a newly assigned driver, or a change to what
    // they care about (pickup, drop-off, date/time, vehicle, pax) under the
    // same driver.
    const pocKind =
      driverId && driverId !== previousDriverId
        ? 'assigned'
        : decision.notifyPoc && pocRelevantChange(trip, full)
          ? 'updated'
          : null;
    if (pocKind && full.tracking) {
      const failure = await this.messagePoc(full, pocKind);
      if (failure) {
        notifyWarning = `Changes saved, but the ${pocKind === 'assigned' ? 'assignment' : 'update'} WhatsApp message to the POC failed to send: ${failure}`;
      }
    }

    // Partner notifications — a driver/company actually lost this job, not
    // merely an unrelated field edit. Only losing the job is handled here
    // automatically. Gaining one (a partner driver or a bare partner company)
    // never emails on its own: the form opens the review-then-send screen and
    // nothing leaves until the dispatcher clicks Send.
    const lost =
      previousPartnerId && previousPartnerId !== finalPartnerIdResolved
        ? await this.notifyPartnerDriverCancelled(trip.partner, full)
        : previousDirectPartnerId &&
            previousDirectPartnerId !== finalDirectPartnerIdResolved
          ? await this.notifyDirectPartnerCancelled(trip.directPartner, full)
          : previousDriverId && previousDriverId !== driverId
            ? await this.notifyOwnDriverCancelled(trip)
            : NOBODY_TOLD;
    if (lost.warning) {
      notifyWarning = notifyWarning
        ? `${notifyWarning} ${lost.warning}`
        : lost.warning;
    }

    // A booking moved to another customer is no longer the former one's: they
    // are told it is cancelled and their link stops working, and the new
    // customer gets a confirmation of their own (below).
    if (
      full.clientId !== trip.clientId &&
      (trip.clientTrackToken || trip.clientConfirmationSentAt)
    ) {
      if (
        trip.emailConfirmation &&
        trip.clientConfirmationSentAt &&
        !trip.assignmentCancelled
      ) {
        const failure = await this.emailClient(trip, ClientEmailKind.CANCELLED);
        if (failure) {
          const warning = `Changes saved, but ${failure}`;
          notifyWarning = notifyWarning
            ? `${notifyWarning} ${warning}`
            : warning;
        }
      }
      await this.prisma.trip.update({
        where: { id: trip.id },
        data: { clientTrackToken: null, clientConfirmationSentAt: null },
      });
      full = await this.findByRefOrThrow(newRef);
    }

    // Each Google call is billed: only when the drive itself may differ.
    // Before the client's email, which gives the new ETA.
    if (estimateInputsChanged(trip, full)) {
      full.estimatedEndAt = await this.refreshEstimatedEnd(newRef);
    }

    // The client hears about it by email (see clientEmailAfterEdit).
    const clientKind = clientEmailAfterEdit(trip, full);
    const added =
      clientKind === ClientEmailKind.CONFIRMED
        ? []
        : newClientRecipients(trip, full);
    const clientEmails: [ClientEmailKind, string[]][] = [];
    if (clientKind) {
      const told = clientRecipients(full).filter((to) => !added.includes(to));
      clientEmails.push([clientKind, told]);
    }
    clientEmails.push([ClientEmailKind.CONFIRMED, added]);
    for (const [kind, recipients] of clientEmails) {
      const failure = await this.emailClient(full, kind, recipients);
      if (failure) {
        const warning = `Changes saved, but ${failure}`;
        notifyWarning = notifyWarning ? `${notifyWarning} ${warning}` : warning;
      }
    }

    // A Meet & Greet was added to (or changed on) a job the partner already
    // has: they are told at once, so the review screen is not needed.
    let subcontractUpdateRequired = awaitingUpdateEmail;
    if (
      awaitingUpdateEmail &&
      vipNoteOf(trip.instructions) !== vipNoteOf(full.instructions)
    ) {
      if (await this.autoUpdatePartner(newRef, true))
        subcontractUpdateRequired = false;
    }

    this.realtime.emitTripChanged(newRef);
    // A page still open on the former ref (the client's tracking link) has to
    // hear that this booking changed too.
    if (newRef !== trip.ref) this.realtime.emitTripChanged(trip.ref);
    return {
      ok: true,
      trip: await this.findByRefOrThrow(newRef),
      notifyWarning,
      // Edited, same partner, already sub-contracted: the partner has to be
      // told (and confirm again) — the form opens the review-then-send screen.
      subcontractUpdateRequired,
      vipCancellation,
      cancelNotice: lost.notice,
      driverSendRequired:
        statusReset &&
        !!full.driverId &&
        !full.subContractor &&
        isSentAndLive(trip.steps),
    };
  }

  // Lightweight counterpart to update() for the Planning Gantt's drag&drop:
  // patches only driverRef and/or fleetRegNbr, deliberately kept independent
  // from update()'s much larger flow (client/price/ref regeneration, etc.)
  // rather than extracted from it.
  async assign(
    ref: string,
    dto: AssignTripDto,
    user: AuthenticatedUser,
  ): Promise<UpdateTripResponseEntity> {
    const trip = await this.findByRefOrThrow(ref);
    const hadDriver = !!trip.driverId;
    const before = toBeforeEdit(trip);
    const options = { now: new Date(), pastEditAction: 'Reassigning' as const };

    const denied = refuseEditPermission(
      before,
      { priceEur: before.priceEur, partnerRateEur: before.partnerRateEur },
      user,
      options,
    );
    if (denied) throw toException(denied);

    const data: Prisma.TripUpdateInput = {};
    let driverId = trip.driverId;

    if (dto.driverRef !== undefined) {
      const driver = dto.driverRef
        ? await this.prisma.driver.findUnique({ where: { ref: dto.driverRef } })
        : null;
      if (dto.driverRef && !driver) {
        throw new BadRequestException(
          `driverRef "${dto.driverRef}" does not match an existing driver`,
        );
      }
      driverId = driver?.id ?? null;
      if (driverId !== trip.driverId) {
        data.driver = driverId
          ? { connect: { id: driverId } }
          : { disconnect: true };
        // The same rule the full PUT runs (shouldHonourReservedVehicle): only
        // a driver actually being (re)assigned, and never over a Reg Nbr named
        // in the same call — one named here is written by the block below
        // either way.
        if (
          driverId &&
          shouldHonourReservedVehicle({
            driverId,
            previousDriverId: trip.driverId,
            fleetRegNbr: dto.fleetRegNbr,
          })
        ) {
          const reserved = await this.findReservedVehicle(
            driverId,
            trip.vehicleType?.name,
          );
          if (reserved) data.fleetVehicle = { connect: { id: reserved.id } };
        }
      }
    }

    if (dto.fleetRegNbr !== undefined) {
      const fleetVehicle = dto.fleetRegNbr
        ? await this.resolveFleetVehicle(dto.fleetRegNbr)
        : null;
      if (fleetVehicle && trip.vehicleType) {
        const incompatible = refuseIncompatibleFleetVehicle(
          trip.vehicleType.name,
          fleetVehicle,
        );
        if (incompatible) throw toException(incompatible);
      }
      data.fleetVehicle = fleetVehicle
        ? { connect: { id: fleetVehicle.id } }
        : { disconnect: true };
    }

    if (Object.keys(data).length === 0) {
      return {
        ok: true,
        trip,
        notifyWarning: null,
        subcontractUpdateRequired: false,
      };
    }

    // The same rules the full PUT runs (see update()) — this route just cannot
    // reach the price, the POC or the sub-contract, so it hands those back
    // unchanged and the rules see no change in them.
    //
    // `notifyPoc: hadDriver` is the legacy's own funnelling of every quick edit
    // through the full PUT with `notifyDriver: hadDriver` (quickUpdateTrip,
    // common.js:3310): a booking that already had a driver had already been
    // announced, so the POC is told it changed. One that had none has nothing
    // to correct yet.
    const decision = decideAssignment(
      before,
      {
        driverId,
        partnerId: trip.partnerId,
        // This route never touches the partner/direct-partner assignment —
        // only driverRef/fleetRegNbr — so both are handed back unchanged.
        directPartnerId: trip.directPartnerId,
        subContractor: trip.subContractor,
        tracking: trip.tracking,
        priceEur: before.priceEur,
        partnerRateEur: before.partnerRateEur,
        pocName: trip.pocName,
        pocPhone: trip.pocPhone,
        notifyPoc: hadDriver,
      },
      user,
      options,
    );
    if (decision.refusal) throw toException(decision.refusal);

    data.dispatched = decision.dispatched;
    // A new assignee also clears a cancelled assignment; the status reset for
    // any driver-relevant change (vehicle included) happens just below.
    if (decision.reassigned) {
      data.assignmentCancelled = false;
      data.assignmentCancelledAt = null;
      data.cancellationFee = null;
    }

    await this.prisma.trip.update({ where: { id: trip.id }, data });
    const updated = await this.findByRefOrThrow(ref);
    // Same reset as update(): a new driver or vehicle means the job has to be
    // sent again and accepted again.
    const statusReset =
      decision.reassigned ||
      (isBeforeArrival(trip) && driverRelevantChange(trip, updated));
    if (statusReset) {
      await this.prisma.tripStep.deleteMany({ where: { tripId: trip.id } });
      if (trip.partnerDeclinedAt || trip.partnerUpdatePending) {
        await this.prisma.trip.update({
          where: { id: trip.id },
          data: { partnerDeclinedAt: null, partnerUpdatePending: false },
        });
      }
    }
    if (decision.stampTransmitted) {
      await this.prisma.tripStep.create({
        data: { tripId: trip.id, step: TripStepKind.TRANSMITTED },
      });
    }

    // Non-blocking, exactly as in update(): the reassignment is saved either
    // way, the caller just learns the message didn't go out.
    let notifyWarning: string | null = null;
    const pocKind =
      driverId && driverId !== trip.driverId
        ? 'assigned'
        : decision.notifyPoc && pocRelevantChange(trip, updated)
          ? 'updated'
          : null;
    if (pocKind && updated.tracking) {
      const failure = await this.messagePoc(updated, pocKind);
      if (failure) {
        notifyWarning = `Assignment saved, but the ${pocKind === 'assigned' ? 'assignment' : 'update'} WhatsApp message to the POC failed to send: ${failure}`;
      }
    }
    const lost =
      trip.driverId && trip.driverId !== driverId
        ? await this.notifyOwnDriverCancelled(trip)
        : NOBODY_TOLD;
    if (lost.warning) {
      notifyWarning = notifyWarning
        ? `${notifyWarning} ${lost.warning}`
        : lost.warning;
    }
    // Same as update(): a cancelled booking given a driver again is back on.
    const clientKind = clientEmailAfterEdit(trip, updated);
    if (clientKind) {
      const failure = await this.emailClient(updated, clientKind);
      if (failure) {
        const warning = `Assignment saved, but ${failure}`;
        notifyWarning = notifyWarning ? `${notifyWarning} ${warning}` : warning;
      }
    }

    this.realtime.emitTripChanged(ref);
    return {
      ok: true,
      trip: await this.findByRefOrThrow(ref),
      notifyWarning,
      subcontractUpdateRequired: false,
      cancelNotice: lost.notice,
    };
  }

  async cancelAssignment(
    ref: string,
    dto: CancelAssignmentDto,
    user: AuthenticatedUser,
  ): Promise<CancelAssignmentResponseEntity> {
    const trip = await this.findByRefOrThrow(ref);
    // A completed trip is in the invoicing: cancelling it is behind the
    // admin's password, on top of the role.
    if (isTripCompleted(trip)) {
      await this.requireAdminPassword(user, dto.adminPassword);
    }

    // Automatic, unlike a fresh partner-driver dispatch — there's no "Send"
    // click to gate this behind, and the whole point of cancelling is that
    // whoever had the job stops expecting it. A partner's own driver gets
    // both channels (they have a WhatsApp number); a bare partner company
    // gets the email only.
    const lost = trip.partner
      ? await this.notifyPartnerDriverCancelled(trip.partner, trip)
      : trip.directPartner
        ? await this.notifyDirectPartnerCancelled(trip.directPartner, trip)
        : await this.notifyOwnDriverCancelled(trip);
    // So does the VIP Meet & Greet company, once it was sent the request.
    const vipFailure = await this.notifyVipCancelled(trip);
    // A client who was sent a confirmation is told it is cancelled — before a
    // free cancellation deletes the booking (and its tracking link with it).
    const clientFailure =
      trip.emailConfirmation && trip.clientConfirmationSentAt
        ? await this.emailClient(trip, ClientEmailKind.CANCELLED)
        : null;
    const notifyWarning =
      [
        lost.warning,
        vipFailure && `Booking cancelled, but ${vipFailure}`,
        clientFailure && `Booking cancelled, but ${clientFailure}`,
      ]
        .filter(Boolean)
        .join(' ') || null;

    // A driver who had been sent the trip keeps seeing its card in the app
    // (today or tomorrow), and the partner's chauffeur link shows it
    // Cancelled: the steps and driver link are about to go.
    const sentTo = trip.steps.some((s) => s.step === TripStepKind.TRANSMITTED)
      ? (trip.driver ?? trip.partner)
      : null;
    const partnerKey = this.partnerKeyFor(trip);
    const keepCard =
      sentTo || partnerKey
        ? [
            // Older cards have served their purpose (two days after pickup).
            this.prisma.cancelledTripCard.deleteMany({
              where: {
                pickupAt: { lt: DateTime.now().minus({ days: 2 }).toJSDate() },
              },
            }),
            this.prisma.cancelledTripCard.create({
              data: {
                driverId: sentTo?.id ?? null,
                partnerKey,
                ref: trip.ref,
                pickupAt: trip.pickupAt,
                timezone: trip.timezone,
                pickupLocation: trip.pickupLocation,
                dropoffLocation: trip.dropoffLocation,
                passengerName: trip.passengerName,
                paxCount: trip.paxCount,
                vehicleTypeName: trip.vehicleType?.name ?? null,
                clientName: clientDisplayName(trip.client),
                clientRef: trip.client.ref,
              },
            }),
          ]
        : [];

    if (!dto.cancellationFee || dto.cancellationFee === CancellationFee.FREE) {
      await this.prisma.$transaction([
        ...keepCard,
        this.prisma.tripStep.deleteMany({ where: { tripId: trip.id } }),
        this.prisma.trip.delete({ where: { id: trip.id } }),
      ]);
      await this.tripRef.release(trip.ref);
      this.realtime.emitTripChanged(trip.ref);
      return {
        ok: true,
        deleted: true,
        notifyWarning,
        cancelNotice: lost.notice,
      };
    }

    await this.prisma.$transaction([
      ...keepCard,
      this.prisma.tripStep.deleteMany({ where: { tripId: trip.id } }),
      this.prisma.trip.update({
        where: { id: trip.id },
        data: {
          driverId: null,
          partnerDeclinedAt: null,
          partnerUpdatePending: false,
          assignmentCancelled: true,
          assignmentCancelledAt: new Date(),
          cancellationFee: dto.cancellationFee,
          // Kept when the email failed: cancelling again tries again.
          ...(!vipFailure && VIP_REQUEST_CLEARED),
        },
      }),
    ]);
    this.realtime.emitTripChanged(ref);
    return {
      ok: true,
      trip: await this.findByRefOrThrow(ref),
      notifyWarning,
      cancelNotice: lost.notice,
    };
  }

  /**
   * Emails the client about this booking, with the secure tracking link: one
   * email per address, so nobody sees the others'. Never throws: returns what
   * went wrong, for the caller to report, or null. With no address, nothing
   * goes out. One delivered confirmation is enough for the booking to count as
   * confirmed; the dispatcher is told which address failed.
   */
  private async emailClient(
    trip: TripWithRelations,
    kind: ClientEmailKind,
    recipients = clientRecipients(trip),
  ): Promise<string | null> {
    if (recipients.length === 0) return null;
    const failure = (to: string, err: unknown) =>
      `the ${kind.toLowerCase()} email to the client (${to}) failed to send: ${(err as Error).message}`;
    try {
      let trackUrl: string | null = null;
      if (kind !== ClientEmailKind.CANCELLED) {
        const token = await this.ensureClientTrackToken(trip);
        const base = this.config
          .get('PUBLIC_API_URL', { infer: true })
          .replace(/\/+$/, '');
        trackUrl = `${base}/track/${token}`;
      }
      const company = await this.company.get();
      const email = buildClientEmail(
        kind,
        trip,
        trackUrl,
        company.name ?? null,
        await this.clientEta(trip),
      );
      const failures: string[] = [];
      for (const to of recipients) {
        try {
          await this.partnerMailer.send(
            to,
            email.subject,
            email.text,
            email.html,
          );
        } catch (err) {
          failures.push(failure(to, err));
        }
      }
      if (
        kind === ClientEmailKind.CONFIRMED &&
        failures.length < recipients.length
      ) {
        await this.prisma.trip.update({
          where: { id: trip.id },
          data: { clientConfirmationSentAt: new Date() },
        });
      }
      return failures.join(' ') || null;
    } catch (err) {
      return failure(recipients.join(', '), err);
    }
  }

  /** What the client tracking link shows; null when no booking carries this token. */
  async clientTrackView(token: string): Promise<ClientTrackEntity | null> {
    if (!token) return null;
    const trip = await this.prisma.trip.findUnique({
      where: { clientTrackToken: token },
      include: TRIP_INCLUDE,
    });
    if (!trip) return null;
    if (trip.assignmentCancelled) {
      return {
        status: ClientTrackStatus.CANCELLED,
        ref: null,
        trip: null,
        eta: null,
      };
    }
    if (clientTrackExpiresAt(trip) <= new Date()) {
      return {
        status: ClientTrackStatus.EXPIRED,
        ref: null,
        trip: null,
        eta: null,
      };
    }
    return {
      status: ClientTrackStatus.ACTIVE,
      ref: trip.ref,
      trip: this.publicTrip(trip, false),
      eta: await this.clientEta(trip),
    };
  }

  /**
   * The client tracking link's token, created on first need: the confirmation
   * email, or the Bookings board's ref (ref-opens-client-tracking.md), which
   * emails nobody. Either way the same token, so one link per booking.
   */
  private async ensureClientTrackToken(trip: {
    id: string;
    clientTrackToken: string | null;
  }): Promise<string> {
    if (trip.clientTrackToken) return trip.clientTrackToken;
    const token = newClientTrackToken();
    await this.prisma.trip.update({
      where: { id: trip.id },
      data: { clientTrackToken: token },
    });
    return token;
  }

  async clientTrackToken(ref: string): Promise<ClientTrackTokenEntity> {
    const trip = await this.findByRefOrThrow(ref);
    return { token: await this.ensureClientTrackToken(trip) };
  }

  /** The ETA shown to the client — see docs/feature-requests/client-eta.md. */
  private async clientEta(trip: TripWithRelations): Promise<ClientEta | null> {
    if (!trip.estimatedEndAt) return null;
    const zone = await resolveClientTimezone(trip.client, {
      cityZone: (city, country) => this.cityZone(city, country),
      countryZone: async (code) =>
        (await this.prisma.country.findUnique({ where: { code } }))
          ?.defaultTimezone ?? null,
    });
    return clientEta(trip, zone);
  }

  /** Null when the city can't be found: the country's zone applies then. */
  private async cityZone(
    city: string,
    country: string,
  ): Promise<string | null> {
    const key = `${city.toLowerCase()}|${country}`;
    const known = this.cityZones.get(key);
    if (known) return known;
    try {
      const { tz } = await this.geo.geocodeTz(`${city}, ${country}`);
      this.cityZones.set(key, tz);
      return tz;
    } catch {
      return null;
    }
  }

  /**
   * Stores when the trip is expected to end (Bookings list, after the pickup
   * time). Never fails the save: without an answer from Google the trip just
   * shows no estimate.
   */
  private async refreshEstimatedEnd(ref: string): Promise<Date | null> {
    const trip = await this.prisma.trip.findUnique({ where: { ref } });
    if (!trip) return null;
    const travel = needsTravelTime(trip)
      ? await this.geo.travelMinutes(
          trip.pickupLocation,
          trip.dropoffLocation ?? '',
          trip.pickupAt,
        )
      : null;
    const end = estimatedEndAt(trip, travel);
    await this.prisma.trip.update({
      where: { id: trip.id },
      data: { estimatedEndAt: end },
    });
    return end;
  }

  private requireAdminPassword(
    user: AuthenticatedUser,
    password: string | undefined,
  ): Promise<void> {
    return requireAdminPassword(this.prisma, user.id, password);
  }

  /**
   * Closes a sub-contracted booking by hand (Sent/Confirmed → Done) so it can
   * be invoiced. The partner has no driver link to mark it Done, so an admin
   * does it, re-entering their own password as the final check.
   */
  async completeSubcontract(
    ref: string,
    password: string,
    user: AuthenticatedUser,
  ): Promise<TripActionResponseEntity> {
    await this.requireAdminPassword(user, password);

    const trip = await this.findByRefOrThrow(ref);
    const blocker = subcontractCompletionBlocker(trip);
    if (blocker) throw new BadRequestException(blocker);

    // Every step the partner never reported is filled in, so the booking
    // reads Done and its history stays a complete pipeline.
    const present = new Set(trip.steps.map((s) => s.step));
    await this.prisma.tripStep.createMany({
      data: TRIP_STEP_ORDER.filter((step) => !present.has(step)).map(
        (step) => ({ tripId: trip.id, step }),
      ),
    });
    this.realtime.emitTripChanged(ref);
    return { ok: true, trip: await this.findByRefOrThrow(ref) };
  }

  async advanceStep(ref: string): Promise<TripActionResponseEntity> {
    const trip = await this.findByRefOrThrow(ref);
    if (trip.assignmentCancelled) {
      throw new BadRequestException(
        'This trip is cancelled (Stop status): reassign a driver before advancing the status.',
      );
    }
    // A sub-contracted job's early statuses are recorded by hand: the partner
    // is often told or confirms outside the app.
    const subcontractStep = nextSubcontractStep(trip);
    if (subcontractStep) {
      if (subcontractStep === TripStepKind.TRANSMITTED) {
        await this.prisma.trip.update({
          where: { id: trip.id },
          data: { dispatched: true, partnerUpdatePending: false },
        });
      }
      await this.stampStep(trip.id, subcontractStep);
      this.realtime.emitTripChanged(ref);
      return { ok: true, trip: await this.findByRefOrThrow(ref) };
    }
    if (trip.subContractor && !trip.partnerId) {
      throw new BadRequestException(
        'This job is sub-contracted to a company with no driver on file — status stays at Sent.',
      );
    }

    const present = new Set(trip.steps.map((s) => s.step));
    let currentIndex = -1;
    TRIP_STEP_ORDER.forEach((key, i) => {
      if (present.has(key)) currentIndex = i;
    });
    const nextIndex = currentIndex + 1;
    if (nextIndex >= TRIP_STEP_ORDER.length) {
      throw new BadRequestException(
        'This trip is already at its last status (Completed).',
      );
    }
    const nextStep = TRIP_STEP_ORDER[nextIndex];

    if (
      nextStep === TripStepKind.TRANSMITTED ||
      nextStep === TripStepKind.RECEIVED
    ) {
      await this.prisma.tripStep.create({
        data: { tripId: trip.id, step: nextStep },
      });
      this.realtime.emitTripChanged(ref);
      return { ok: true, trip: await this.findByRefOrThrow(ref) };
    }

    const messageKey = STEP_MESSAGE_KEY[nextStep];
    if (!trip.tracking || !messageKey || !this.notifications.enabled) {
      await this.prisma.tripStep.create({
        data: { tripId: trip.id, step: nextStep },
      });
      this.realtime.emitTripChanged(ref);
      return {
        ok: true,
        trip: await this.findByRefOrThrow(ref),
        skipped: true,
      };
    }

    const body = MESSAGES[messageKey](buildTripMessageContext(trip));
    try {
      await this.notifications.send(trip.pocPhone!, body);
    } catch (err) {
      throw new InternalServerErrorException((err as Error).message);
    }
    await this.prisma.tripStep.create({
      data: { tripId: trip.id, step: nextStep },
    });
    this.realtime.emitTripChanged(ref);
    return { ok: true, trip: await this.findByRefOrThrow(ref) };
  }

  /** A step from the signed-in driver, on their own trip only. */
  async notifyAsDriver(
    driverId: string,
    ref: string,
    step: DriverStep,
    point: GpsPointDto,
  ): Promise<PublicTripActionResponseEntity> {
    await this.driverTripOrThrow(driverId, ref);
    return this.notify(ref, step, point);
  }

  private async notify(
    ref: string,
    step: DriverStep,
    point: GpsPointDto = {},
  ): Promise<PublicTripActionResponseEntity> {
    const trip = await this.findByRefOrThrow(ref);
    if (trip.assignmentCancelled) {
      throw new BadRequestException(
        'This trip is cancelled (Stop status): status updates are no longer accepted.',
      );
    }

    const messageKey = STEP_MESSAGE_KEY[step];
    if (!trip.tracking || !messageKey || !this.notifications.enabled) {
      await this.stampStep(trip.id, TripStepKind[step], point);
      this.realtime.emitTripChanged(ref);
      return {
        ok: true,
        trip: this.publicTrip(await this.findByRefOrThrow(ref), true),
        skipped: true,
      };
    }

    const body = MESSAGES[messageKey](buildTripMessageContext(trip));
    try {
      await this.notifications.send(trip.pocPhone!, body);
    } catch (err) {
      throw new InternalServerErrorException((err as Error).message);
    }
    await this.stampStep(trip.id, TripStepKind[step], point);
    this.realtime.emitTripChanged(ref);
    return {
      ok: true,
      trip: this.publicTrip(await this.findByRefOrThrow(ref), true),
    };
  }

  /**
   * The public view of a trip. `tracking` there means "the POC hears of each
   * step by WhatsApp": never true while WhatsApp is switched off.
   */
  private publicTrip(trip: TripForPublicView, viewerIsDriver: boolean) {
    return toPublicTrip(
      { ...trip, tracking: trip.tracking && this.notifications.enabled },
      viewerIsDriver,
    );
  }

  /** One WhatsApp to the booking's POC; returns the failure reason, null when sent or when there is nobody to tell. */
  private async messagePoc(
    trip: TripForMessage & { pocPhone: string | null },
    kind: 'assigned' | 'updated',
  ): Promise<string | null> {
    if (!trip.pocPhone || !this.notifications.enabled) return null;
    try {
      await this.notifications.send(
        trip.pocPhone,
        MESSAGES[kind](buildTripMessageContext(trip)),
      );
      return null;
    } catch (err) {
      return (err as Error).message;
    }
  }

  /** The own driver's message to review, with their link — see dispatchDriver. */
  async driverEmail(
    ref: string,
    kind: SubcontractEmailKind,
  ): Promise<SubcontractEmailEntity> {
    const trip = await this.findByRefOrThrow(ref);
    if (!trip.driver)
      throw new BadRequestException('No driver assigned to this trip.');
    const name = driverDisplayName(trip.driver);
    const updated = kind === SubcontractEmailKind.UPDATED;
    const base = this.config
      .get('PUBLIC_API_URL', { infer: true })
      .replace(/\/+$/, '');
    const details = MESSAGES.driverDispatch(
      buildTripMessageContext(trip),
      { name },
      updated,
    );
    return {
      to: trip.driver.email,
      subject: `${updated ? 'UPDATED' : 'NEW'} BOOKING - ${trip.ref}`,
      body: `${details}\n\nYour booking: ${base}/driver/${encodeURIComponent(trip.ref)}`,
      whatsapp: this.whatsappTarget(name, trip.driver.phone),
    };
  }

  /** Null without a number, or when the server sends WhatsApp itself. */
  private whatsappTarget(
    name: string,
    phone: string | null,
    linksText = '',
  ): WhatsappTargetEntity | null {
    return phone && !this.notifications.enabled
      ? { name, phone, linksText }
      : null;
  }

  async dispatchDriver(
    ref: string,
    dto: DispatchDriverDto = {},
  ): Promise<TripEntity> {
    const trip = await this.findByRefOrThrow(ref);
    const assignee = trip.driver ?? trip.partner;
    if (!assignee)
      throw new BadRequestException(
        'No driver or partner assigned to this trip.',
      );
    // What was reviewed goes to an own driver by email first: a failure there
    // leaves the trip unsent. A partner's goes through sendSubcontractEmail.
    if (dto.subject && dto.body && trip.driver?.email) {
      try {
        await this.partnerMailer.send(trip.driver.email, dto.subject, dto.body);
      } catch (err) {
        throw new InternalServerErrorException((err as Error).message);
      }
    }
    // WhatsApp off: the dispatcher's own WhatsApp takes over (driverEmail).
    if (this.notifications.enabled) {
      if (!assignee.phone)
        throw new BadRequestException(
          'This driver/partner has no mobile number on file.',
        );
      const body = MESSAGES.driverDispatch(buildTripMessageContext(trip), {
        name: driverDisplayName(assignee),
      });
      try {
        await this.notifications.send(assignee.phone, body);
      } catch (err) {
        throw new InternalServerErrorException((err as Error).message);
      }
    }
    await this.prisma.trip.update({
      where: { id: trip.id },
      data: { dispatched: true },
    });
    if (!trip.steps.some((s) => s.step === TripStepKind.TRANSMITTED)) {
      await this.prisma.tripStep.create({
        data: { tripId: trip.id, step: TripStepKind.TRANSMITTED },
      });
    }
    this.realtime.emitTripChanged(ref);
    return this.findByRefOrThrow(ref);
  }

  /**
   * A Partner company's booking (no driver named) was taken back or
   * reassigned elsewhere — automatic email, same "real send" as the
   * assignment notice above; there's no driver to WhatsApp here either.
   */
  private async notifyDirectPartnerCancelled(
    partner: {
      email: string;
      mobile: string | null;
      companyName: string | null;
      contactName: string;
    } | null,
    trip: TripForSubcontractEmail,
  ): Promise<CancelOutcome> {
    if (!partner?.email) return NOBODY_TOLD;
    const company = await this.company.get();
    const draft = buildCanceledSubcontractEmail(
      trip,
      partner.email,
      company.name ?? null,
    );
    let warning: string | null = null;
    try {
      await this.partnerMailer.send(partner.email, draft.subject, draft.body);
    } catch (err) {
      warning = `the cancellation email to the partner failed to send: ${(err as Error).message}`;
    }
    return {
      warning,
      notice: this.cancelNotice(
        partner.companyName || partner.contactName,
        warning ? null : partner.email,
        partner.mobile,
        whatsappText(draft.subject, draft.body),
      ),
    };
  }

  /** Null when the server sends WhatsApp itself: nothing is left to do by hand. */
  private cancelNotice(
    name: string,
    email: string | null,
    phone: string | null,
    text: string,
  ): CancelNoticeEntity | null {
    return this.notifications.enabled ? null : { name, email, phone, text };
  }

  /** An own driver lost a job they had been sent: emailed at once. Nothing to say of one they never got. */
  private async notifyOwnDriverCancelled(
    trip: TripWithRelations,
  ): Promise<CancelOutcome> {
    const { driver } = trip;
    if (!driver || !isSentAndLive(trip.steps)) return NOBODY_TOLD;
    const name = driverDisplayName(driver);
    const subject = `CANCELED BOOKING - ${trip.ref}`;
    const body = MESSAGES.driverCancellation(buildTripMessageContext(trip), {
      name,
    });
    let warning: string | null = null;
    if (driver.email) {
      try {
        await this.partnerMailer.send(driver.email, subject, body);
      } catch (err) {
        warning = `Change saved, but the cancellation email to the driver failed to send: ${(err as Error).message}`;
      }
    }
    return {
      warning,
      notice: this.cancelNotice(
        name,
        warning ? null : driver.email,
        driver.phone,
        whatsappText(subject, body),
      ),
    };
  }

  /**
   * A partner's own driver was taken off a booking (cancelled, or
   * reassigned elsewhere) — unlike a bare partner company, this one has a
   * real WhatsApp number, so both channels fire automatically: the driver is
   * told directly, and their company gets the same cancellation email
   * sendSubcontractEmail's manual "Send" button would have sent.
   */
  private async notifyPartnerDriverCancelled(
    driver:
      | ({
          phone: string | null;
          email: string | null;
          partner: { email: string; mobile: string | null } | null;
        } & Parameters<typeof driverDisplayName>[0])
      | null,
    trip: TripForSubcontractEmail & TripForMessage,
  ): Promise<CancelOutcome> {
    if (!driver) return NOBODY_TOLD;
    const warnings: string[] = [];
    if (driver.phone && this.notifications.enabled) {
      try {
        await this.notifications.send(
          driver.phone,
          MESSAGES.driverCancellation(buildTripMessageContext(trip), {
            name: driverDisplayName(driver),
          }),
        );
      } catch (err) {
        warnings.push(
          `the cancellation WhatsApp to the driver failed to send: ${(err as Error).message}`,
        );
      }
    }
    const to = driver.partner?.email ?? driver.email;
    const company = await this.company.get();
    const draft = buildCanceledSubcontractEmail(trip, to, company.name ?? null);
    let emailed: string | null = null;
    if (to) {
      try {
        await this.partnerMailer.send(to, draft.subject, draft.body);
        emailed = to;
      } catch (err) {
        warnings.push(
          `the cancellation email to the partner failed to send: ${(err as Error).message}`,
        );
      }
    } else {
      warnings.push(
        'the partner has no email address on file, so no cancellation email was sent',
      );
    }
    return {
      warning: warnings.length
        ? `Assignment change saved, but ${warnings.join(' and ')}.`
        : null,
      notice: this.cancelNotice(
        driverDisplayName(driver),
        emailed,
        driver.phone ?? driver.partner?.mobile ?? null,
        whatsappText(draft.subject, draft.body),
      ),
    };
  }

  async setNameboard(
    ref: string,
    file: UploadedNameboard,
  ): Promise<TripEntity> {
    const trip = await this.findByRefOrThrow(ref);

    // Replacing a nameboard: drop the object the trip pointed at, otherwise
    // every replacement would leak an orphan in the bucket (the disk-backed
    // version this replaced never cleaned up either). Best-effort by design —
    // StorageService.delete() logs instead of throwing, so a failed cleanup
    // can't fail the upload that matters.
    if (trip.nameboardUrl?.startsWith(`${NAMEBOARD_URL_PREFIX}/`)) {
      const previousKey = `${NAMEBOARD_KEY_PREFIX}/${basename(trip.nameboardUrl)}`;
      await this.storage.delete(previousKey);
    }

    const filename = `${randomUUID()}${extname(file.originalname)}`;
    await this.storage.put(
      `${NAMEBOARD_KEY_PREFIX}/${filename}`,
      file.buffer,
      file.mimetype,
    );

    await this.prisma.trip.update({
      where: { id: trip.id },
      data: { nameboardUrl: `${NAMEBOARD_URL_PREFIX}/${filename}` },
    });
    this.realtime.emitTripChanged(ref);
    return this.findByRefOrThrow(ref);
  }

  /**
   * The lookups the booking rules need, then the rules themselves.
   *
   * The decisions live in resolveBookingFields() (common/business), where they
   * can be asserted without a database; this is the adapter that reads what
   * they need and turns a refusal into the exception the route owes. Both
   * create() and update() go through it — they accept the same field set
   * (UpdateTripDto is CreateTripDto minus ref), so the ~26 columns
   * they write identically can't drift apart.
   *
   * Callers keep what genuinely differs between them: ref allocation,
   * partner/sub-contractor handling, and the dispatch/reassignment bookkeeping.
   *
   * The independent lookups are batched — this is on the hot dispatch-desk path
   * and used to cost 5-6 sequential round trips. A payload the rules will
   * refuse now pays for them first, which is what asking the rules once, with
   * everything already resolved, costs.
   */
  private async resolveTripInputs(
    dto: CreateTripDto | UpdateTripDto,
    {
      event,
      previousDriverId,
      previousVip,
    }: {
      event: ClientEvent | null;
      previousDriverId?: string | null;
      previousVip?: {
        providerId: string | null;
        meetingPoint: string | null;
        phone: string | null;
        confirmed: boolean;
      };
    },
  ) {
    const [vehicleType, fleetVehicle, client, driver, countryInfo] =
      await Promise.all([
        dto.vehicleType
          ? this.prisma.vehicleType.findUnique({
              where: { name: dto.vehicleType },
            })
          : null,
        dto.fleetRegNbr?.trim() ? this.findFleetVehicle(dto.fleetRegNbr) : null,
        this.prisma.client.findUnique({ where: { ref: dto.clientRef } }),
        dto.driverRef
          ? this.prisma.driver.findUnique({ where: { ref: dto.driverRef } })
          : null,
        this.prisma.country.findUnique({ where: { code: dto.countryCode } }),
      ]);

    // The one lookup that is conditional on a rule rather than on the dto: the
    // reservation is only honoured for a driver actually being (re)assigned
    // (see shouldHonourReservedVehicle).
    const reservedVehicle =
      driver &&
      shouldHonourReservedVehicle({
        driverId: driver.id,
        previousDriverId,
        fleetRegNbr: dto.fleetRegNbr,
      })
        ? await this.findReservedVehicle(driver.id, dto.vehicleType)
        : null;

    let vipProvider: {
      phone: string;
      countryCode: string;
      pricesIncludeVat: boolean;
      rates: VipRateForPrice[];
    } | null = null;
    if (dto.vipProviderId) {
      vipProvider = await this.prisma.vipProvider.findUnique({
        where: { id: dto.vipProviderId },
        include: { rates: true },
      });
      if (!vipProvider) {
        throw new BadRequestException('VIP M&G provider not found.');
      }
    }

    const resolved = resolveBookingFields(dto, {
      client,
      event,
      driver,
      vehicleType,
      fleetVehicle,
      countryInfo,
      reservedVehicle,
    });
    if (resolved.refusal) throw toException(resolved.refusal);

    // The driver's Info carries a "Meet & Greet Service - Arrival|Departure"
    // line while a VIP service is booked (and, once the VIP company has
    // validated, its meeting point and contact); unticking it removes the line.
    const direction = vipProvider
      ? vipDirection(
          {
            pickupIata: dto.pickupIata ?? null,
            dropoffIata: dto.dropoffIata ?? null,
          },
          vipProvider.rates.map((r) => r.airportIata),
        )
      : null;
    const keep =
      previousVip?.confirmed && previousVip.providerId === dto.vipProviderId
        ? previousVip
        : null;
    resolved.data.instructions = withVipNote(
      resolved.data.instructions ?? null,
      direction
        ? vipDriverNote(direction.kind, keep, vipProvider?.phone)
        : null,
    );

    // The M&G is billed on its own invoice line: its retail price (the
    // provider's grid for this many passengers and bags, mark-up applied) is
    // fixed in euros now, at the rate of the day.
    const price =
      vipProvider && direction
        ? await this.vipPriceFor(
            vipProvider,
            direction,
            dto.paxCount ?? 1,
            dto.luggageCount ?? 0,
          )
        : null;
    resolved.data.vipPriceEur = price?.eur ?? null;
    resolved.data.vipPriceIncVat = price?.incVat ?? false;
    resolved.data.vipVatRate = price?.vatRate ?? null;
    return resolved;
  }

  /** The M&G price in euros, with its VAT rule — null when there is nothing to bill or no rate for the airport. */
  private async vipPriceFor(
    provider: {
      countryCode: string;
      pricesIncludeVat: boolean;
      rates: VipRateForPrice[];
    },
    direction: { kind: 'Arrival' | 'Departure'; airport: string },
    pax: number,
    bags: number,
  ): Promise<{ eur: number; incVat: boolean; vatRate: number } | null> {
    const rate = provider.rates.find(
      (r) => r.airportIata.toUpperCase() === direction.airport,
    );
    if (!rate) return null;
    const amount = vipRetailAmount(rate, direction.kind, pax, bags);
    const currency =
      COUNTRIES.find((c) => c.code === provider.countryCode)?.currency ?? 'EUR';
    let eur = amount;
    if (currency !== 'EUR') {
      try {
        const fx = await this.geo.fxRate(currency);
        eur = Math.round(amount * Number(fx.eurPerUnit) * 100) / 100;
      } catch (err) {
        this.logger.warn(
          `VIP M&G price not converted from ${currency}: ${(err as Error).message}`,
        );
        return null;
      }
    }
    const france = provider.countryCode === 'FR';
    return {
      eur,
      incVat: france && provider.pricesIncludeVat,
      vatRate: france ? VIP_FRENCH_VAT_RATE : 0,
    };
  }

  /**
   * The fleet vehicle reserved for this driver, if it's assignable right now:
   * available today, within its event window, and of a category compatible
   * with the booking. Never forces an incompatible or out-of-service vehicle
   * — same guard the legacy applied before auto-filling the Reg Nbr field.
   */
  private async findReservedVehicle(
    driverId: string,
    vehicleTypeName: string | undefined,
  ): Promise<FleetVehicleWithCategory | null> {
    const vehicle = await this.prisma.fleetVehicle.findFirst({
      where: {
        driverId,
        ...fleetVehicleEffectivelyActiveFilter(todayUtcMidnight()),
        ...(vehicleTypeName && {
          category: {
            name: { in: compatibleFleetCategories(vehicleTypeName) },
          },
        }),
      },
      include: FLEET_VEHICLE_INCLUDE,
    });
    return vehicle;
  }

  private findFleetVehicle(
    regNbr: string,
  ): Promise<FleetVehicleWithCategory | null> {
    return this.prisma.fleetVehicle.findFirst({
      where: { regNbr: { equals: regNbr.trim(), mode: 'insensitive' } },
      include: FLEET_VEHICLE_INCLUDE,
    });
  }

  private async resolveFleetVehicle(
    regNbr: string,
  ): Promise<FleetVehicleWithCategory> {
    const fleetVehicle = await this.findFleetVehicle(regNbr);
    if (!fleetVehicle) {
      throw new BadRequestException(
        `No Fleet vehicle with registration "${regNbr}"`,
      );
    }
    return fleetVehicle;
  }

  /** Records (or re-dates) a step, with where the driver was when there is a point. */
  private async stampStep(
    tripId: string,
    step: TripStepKind,
    point: GpsPointDto = {},
  ): Promise<void> {
    const where =
      point.lat !== undefined && point.lng !== undefined
        ? { lat: point.lat, lng: point.lng }
        : { lat: null, lng: null };
    await this.prisma.tripStep.upsert({
      where: { tripId_step: { tripId, step } },
      create: { tripId, step, ...where },
      update: { occurredAt: new Date(), ...where },
    });
  }

  /**
   * A position from the driver app for one of the signed-in driver's trips;
   * stored only during the mission (see DriverPositionsService.record).
   */
  async appPosition(
    driverId: string,
    ref: string,
    dto: DriverPositionDto,
  ): Promise<PositionTrackingEntity> {
    const trip = await this.driverTripOrThrow(driverId, ref);
    const locationOff = dto.locationOff ?? false;
    if (!locationOff && (dto.lat === undefined || dto.lng === undefined)) {
      throw new BadRequestException('lat and lng are required');
    }
    return {
      tracking: await this.positions.record(
        trip,
        dto,
        locationOff,
        PositionSource.APP,
      ),
    };
  }

  /** The driver's trail on a booking, for the booking page. */
  async trail(ref: string): Promise<PositionEntity[]> {
    const trip = await this.findByRefOrThrow(ref);
    return this.positions.trail(trip.id);
  }

  /**
   * The mailto: draft for a sub-contracted job — the mission recap when it is
   * farmed out, the cancellation notice when it is taken back
   * (openSubcontractEmailDraft / openCanceledSubcontractEmailDraft,
   * common.js:2636 and :2686). Nothing is sent by the app: the front opens
   * the dispatcher's own mail client with this pre-filled, and they still
   * press Send themselves.
   *
   * Composed here rather than in the browser for the same reason the invoice
   * mailto isn't: the body needs the company sheet, the partner roster and
   * the trip's own timezone, none of which the form holds.
   */
  async subcontractEmail(
    ref: string,
    query: SubcontractEmailQueryDto,
  ): Promise<SubcontractEmailEntity> {
    const trip = await this.findByRefOrThrow(ref);
    const to = await this.resolvePartnerEmail(trip, query.partnerRef);
    const recipient = await this.resolvePartnerWhatsapp(trip, query.partnerRef);
    const whatsapp = this.whatsappTarget(
      recipient?.name ?? '',
      recipient?.phone ?? null,
      this.partnerLinks(trip, query)?.text,
    );

    if (query.kind === SubcontractEmailKind.CANCELLED) {
      const company = await this.company.get();
      return {
        ...buildCanceledSubcontractEmail(trip, to, company.name ?? null),
        whatsapp,
      };
    }
    return {
      ...buildSubcontractEmail(
        trip,
        to,
        query.kind === SubcontractEmailKind.UPDATED ? 'updated' : 'assigned',
      ),
      whatsapp,
    };
  }

  /**
   * The mission recap carries two buttons — "Confirm booking" (one click moves
   * the booking to Confirmed) and "Decline" (marks it Declined and opens a
   * pre-filled reply in the partner's own mail client) — and the chauffeur's
   * tracking page. Only on the assignment / updated messages, and only when a
   * link secret is configured. The first two are signed with the booking's
   * current details, so they die with the next edit — the update carries fresh
   * ones.
   */
  private partnerLinks(
    trip: TripWithRelations,
    { kind, partnerRef }: SubcontractEmailQueryDto,
  ) {
    const secret = this.config.get('PARTNER_LINK_SECRET', { infer: true });
    const partnerKey = this.partnerKeyFor(trip, partnerRef);
    if (
      !secret ||
      !partnerKey ||
      kind === SubcontractEmailKind.CANCELLED ||
      trip.assignmentCancelled
    ) {
      return null;
    }
    const base = this.config
      .get('PUBLIC_API_URL', { infer: true })
      .replace(/\/+$/, '');
    const token = signPartnerLink(
      secret,
      trip.ref,
      partnerKey,
      driverFingerprint(trip),
    );
    const link = (action: 'confirm' | 'decline') =>
      `${base}/api/partner-links/${encodeURIComponent(trip.ref)}/${action}?t=${token}`;
    const trackToken = signPartnerLink(
      secret,
      trip.ref,
      `${partnerKey}:track`,
      '',
    );
    const urls = {
      confirmUrl: link('confirm'),
      declineUrl: link('decline'),
      trackUrl: `${base}/api/partner-links/${encodeURIComponent(trip.ref)}/track?t=${trackToken}`,
    };
    return {
      urls,
      text: `\n\nConfirm this booking: ${urls.confirmUrl}\nDecline this booking: ${urls.declineUrl}\nChauffeur booking status tracking: ${urls.trackUrl}`,
    };
  }

  /**
   * Actually sends a partner notification, via SMTP from
   * PARTNER_MAILER_FROM (contact@gt-ops.club) — the real send behind the
   * "Send" button on the preview `subcontractEmail` above builds. Re-resolves
   * `to` itself rather than trusting the client, exactly like `subcontractEmail`
   * does; only `subject`/`body` come from the caller, since those are what the
   * dispatcher actually reviewed (and may have edited) in the preview.
   */
  async sendSubcontractEmail(
    ref: string,
    dto: SendSubcontractEmailDto,
  ): Promise<SubcontractEmailSentEntity> {
    const trip = await this.findByRefOrThrow(ref);
    const to = await this.resolvePartnerEmail(trip, dto.partnerRef);
    if (!to) {
      throw new BadRequestException(
        'No email address on file for this partner — nothing was sent.',
      );
    }
    const links = this.partnerLinks(trip, dto);
    const linksText = links?.text ?? '';
    await this.partnerMailer.send(
      to,
      dto.subject,
      `${dto.body}${linksText}`,
      links
        ? buildPartnerEmailHtml(
            dto.body,
            links.urls,
            dto.kind === SubcontractEmailKind.UPDATED
              ? changedEmailLines(trip.partnerEmailBody, dto.body)
              : [],
          )
        : undefined,
    );
    // What this email said, to highlight what differs in the next update.
    if (dto.kind !== SubcontractEmailKind.CANCELLED) {
      await this.prisma.trip.update({
        where: { id: trip.id },
        data: { partnerEmailBody: dto.body },
      });
    }
    // The same notice goes to the partner's WhatsApp when they have a number.
    // The email is already out, so a failure here is reported, not thrown.
    const whatsapp = await this.sendPartnerWhatsapp(trip, dto, linksText);
    if (dto.kind !== SubcontractEmailKind.CANCELLED) {
      // The recap is out: the job is "Sent", waiting for the partner's
      // Confirm or Decline ("Updated - Send ?" included). A partner's driver
      // registered in Cockpit then also has it in the driver app.
      await this.prisma.trip.update({
        where: { id: trip.id },
        data: { dispatched: true, partnerUpdatePending: false },
      });
      await this.stampStep(trip.id, TripStepKind.TRANSMITTED);
      this.realtime.emitTripChanged(trip.ref);
    }
    return { ok: true, to, ...whatsapp };
  }

  /**
   * The request to the VIP Meet & Greet company of a booking — the draft the
   * dispatcher reviews before it is sent (see sendVipEmail).
   */
  async vipEmail(ref: string): Promise<VipEmailEntity> {
    const { trip, provider, attachment } = await this.vipEmailContext(ref);
    const company = await this.company.get();
    const draft = buildVipEmail(trip, provider, {
      companyName: company.name ?? null,
      hasNameboardFile: !!attachment,
    });
    return { ...draft, attachmentName: attachment?.filename ?? null };
  }

  /**
   * Sends it, from the partner mailbox, with the welcome board attached. Like
   * the sub-contract email: always an explicit click, only the subject and body
   * come from the caller — the address and the file are the booking's own.
   */
  async sendVipEmail(
    ref: string,
    dto: SendVipEmailDto,
  ): Promise<VipEmailSentEntity> {
    const { trip, provider, attachment } = await this.vipEmailContext(ref);
    // The validation link (meeting point on a departure, optional contact number) is
    // added like the sub-contract Confirm link; the dispatch mailbox is always
    // copied on the request.
    const secret = this.config.get('PARTNER_LINK_SECRET', { infer: true });
    let text = dto.body;
    let html: string | undefined;
    if (secret) {
      const base = this.config
        .get('PUBLIC_API_URL', { infer: true })
        .replace(/\/+$/, '');
      const url = this.vipConfirmUrl(base, secret, trip);
      text = buildVipEmailText(dto.body, url);
      html = buildVipEmailHtml(dto.body, url);
    }
    await this.partnerMailer.send(
      provider.email,
      dto.subject,
      text,
      html,
      attachment ? [attachment] : undefined,
      this.config.get('PARTNER_MAILER_FROM', { infer: true }),
    );
    // A new request: the VIP company has to validate it (again).
    await this.prisma.trip.update({
      where: { id: trip.id },
      data: {
        vipEmailSentAt: new Date(),
        vipConfirmedAt: null,
        vipMeetingPoint: null,
        vipContactPhone: null,
        ...(vipDirection(trip, provider.airports) && {
          instructions: withVipNote(
            trip.instructions,
            vipDriverNote(
              vipDirection(trip, provider.airports)!.kind,
              null,
              provider.phone,
            ),
          ),
        }),
      },
    });
    this.realtime.emitTripChanged(trip.ref);
    return { ok: true, to: provider.email, attached: !!attachment };
  }

  /** The cancellation for the VIP company this booking has (or had, for a draft made before the save). */
  private async vipCancellationDraft(
    trip: TripWithRelations,
  ): Promise<VipCancellationEntity | null> {
    if (!trip.vipProviderId) return null;
    const provider = await this.prisma.vipProvider.findUnique({
      where: { id: trip.vipProviderId },
      include: { rates: { select: { airportIata: true } } },
    });
    if (!provider) return null;
    const company = await this.company.get();
    return {
      providerId: provider.id,
      ...buildVipCancellationEmail(
        trip,
        {
          name: provider.name,
          email: provider.email,
          airports: provider.rates.map((r) => r.airportIata),
        },
        company.name ?? null,
      ),
    };
  }

  /** Sends the reviewed cancellation, to the company's own address and with dispatch copied, like the request. */
  async sendVipCancellation(
    ref: string,
    dto: SendVipCancellationDto,
  ): Promise<VipEmailSentEntity> {
    const trip = await this.findByRefOrThrow(ref);
    if (trip.vipProviderId === dto.providerId) {
      throw new BadRequestException(
        'This VIP M&G company is booked on this trip: untick the service first.',
      );
    }
    const provider = await this.prisma.vipProvider.findUnique({
      where: { id: dto.providerId },
    });
    if (!provider) throw new NotFoundException('VIP M&G provider not found.');
    await this.mailVipCancellation({ ...dto, to: provider.email });
    return { ok: true, to: provider.email, attached: false };
  }

  private mailVipCancellation(mail: {
    to: string;
    subject: string;
    body: string;
  }): Promise<void> {
    return this.partnerMailer.send(
      mail.to,
      mail.subject,
      mail.body,
      undefined,
      undefined,
      this.config.get('PARTNER_MAILER_FROM', { infer: true }),
    );
  }

  /**
   * The whole booking is cancelled: the VIP company that was asked is told at
   * once, like the partner. Never throws: returns what went wrong, or null.
   */
  private async notifyVipCancelled(
    trip: TripWithRelations,
  ): Promise<string | null> {
    if (!trip.vipEmailSentAt) return null;
    try {
      const draft = await this.vipCancellationDraft(trip);
      if (draft) await this.mailVipCancellation(draft);
      return null;
    } catch (err) {
      return `the cancellation email to the VIP M&G company failed to send: ${(err as Error).message}`;
    }
  }

  private vipConfirmUrl(
    base: string,
    secret: string,
    trip: Parameters<typeof vipFingerprint>[0] & { ref: string },
  ): string {
    const token = signPartnerLink(
      secret,
      trip.ref,
      `vip:${trip.vipProviderId}`,
      vipFingerprint(trip),
    );
    return `${base}/api/vip-links/${encodeURIComponent(trip.ref)}/confirm?t=${token}`;
  }

  private async vipLinkTrip(ref: string, token: string) {
    const secret = this.config.get('PARTNER_LINK_SECRET', { infer: true });
    const trip = await this.prisma.trip.findUnique({ where: { ref } });
    if (!secret || !trip || !trip.vipProviderId) return null;
    // A cancelled service can no longer be validated from the old email.
    if (!trip.vipEmailSentAt || trip.assignmentCancelled) return null;
    return verifyPartnerLink(
      secret,
      trip.ref,
      `vip:${trip.vipProviderId}`,
      vipFingerprint(trip),
      token,
    )
      ? trip
      : null;
  }

  private async vipTripDirection(trip: {
    vipProviderId: string | null;
    pickupIata: string | null;
    dropoffIata: string | null;
  }) {
    if (!trip.vipProviderId) return null;
    const provider = await this.prisma.vipProvider.findUnique({
      where: { id: trip.vipProviderId },
      include: { rates: { select: { airportIata: true } } },
    });
    const direction = vipDirection(
      trip,
      (provider?.rates ?? []).map((r) => r.airportIata),
    );
    return direction
      ? { ...direction, providerPhone: provider?.phone ?? null }
      : null;
  }

  /** What the VIP company sees on opening its validation link: the service, and the form to fill in. */
  async vipLinkPreview(
    ref: string,
    token: string,
  ): Promise<{
    state: 'invalid' | 'already' | 'ready';
    summary?: string;
    askMeetingPoint?: boolean;
  }> {
    const trip = await this.vipLinkTrip(ref, token);
    if (!trip) return { state: 'invalid' };
    if (trip.vipConfirmedAt) return { state: 'already' };
    const direction = await this.vipTripDirection(trip);
    const local = DateTime.fromJSDate(trip.pickupAt).setZone(
      trip.timezone ?? 'utc',
    );
    return {
      state: 'ready',
      askMeetingPoint: direction?.kind === 'Departure',
      summary: `${local.toFormat('dd/MM/yyyy HH:mm')} — ${trip.passengerName}${trip.flightNumber ? ` — flight ${trip.flightNumber}` : ''}`,
    };
  }

  /** The VIP company validates: the meeting point is mandatory on a departure, the contact number never is. */
  async confirmByVipLink(
    ref: string,
    token: string,
    meetingPoint: string,
    phone: string,
  ): Promise<
    | { outcome: 'confirmed' | 'already' | 'invalid' }
    | { outcome: 'missing'; message: string; askMeetingPoint: boolean }
  > {
    const trip = await this.vipLinkTrip(ref, token);
    if (!trip) return { outcome: 'invalid' };
    if (trip.vipConfirmedAt) return { outcome: 'already' };
    const direction = await this.vipTripDirection(trip);
    const problem = vipValidationProblem(
      direction?.kind ?? null,
      meetingPoint,
      phone,
    );
    if (problem) {
      return {
        outcome: 'missing',
        message: problem,
        askMeetingPoint: direction?.kind === 'Departure',
      };
    }
    // The meeting point only exists for a departure.
    const meeting = direction?.kind === 'Departure' ? meetingPoint.trim() : '';
    // The validation goes straight into the driver's Info.
    await this.prisma.trip.update({
      where: { id: trip.id },
      data: {
        vipConfirmedAt: new Date(),
        vipMeetingPoint: meeting || null,
        vipContactPhone: phone.trim() || null,
        ...(direction && {
          instructions: withVipNote(
            trip.instructions,
            vipDriverNote(
              direction.kind,
              { meetingPoint: meeting || null, phone: phone.trim() || null },
              direction.providerPhone,
            ),
          ),
        }),
      },
    });
    this.realtime.emitTripChanged(trip.ref);
    await this.autoUpdatePartner(trip.ref);
    return { outcome: 'confirmed' };
  }

  /**
   * The VIP line of the Info changed (a Meet & Greet was booked, or its
   * meeting point and contact were given): the sub-contracted partner who has
   * the job is told at once with an "updated" email — no review screen — in
   * which what changed is highlighted. Best effort: the change is already
   * saved, so a mail failure is logged. `alreadySent` skips the "was it ever
   * transmitted" check when the caller knows it was (an edit of a sent job).
   * Returns whether the email went out.
   */
  private async autoUpdatePartner(
    ref: string,
    alreadySent = false,
  ): Promise<boolean> {
    try {
      const trip = await this.findByRefOrThrow(ref);
      const sentToPartner =
        trip.subContractor &&
        (!!trip.partnerId || !!trip.directPartnerId) &&
        !trip.assignmentCancelled &&
        !trip.partnerDeclinedAt &&
        (alreadySent ||
          trip.steps.some((s) => s.step === TripStepKind.TRANSMITTED));
      if (!sentToPartner) return false;
      const draft = await this.subcontractEmail(ref, {
        kind: SubcontractEmailKind.UPDATED,
      });
      await this.sendSubcontractEmail(ref, {
        kind: SubcontractEmailKind.UPDATED,
        subject: draft.subject,
        body: draft.body,
      });
      return true;
    } catch (err) {
      this.logger.warn(
        `The partner of ${ref} could not be notified of the VIP change: ${(err as Error).message}`,
      );
      return false;
    }
  }

  private async vipEmailContext(ref: string) {
    const trip = await this.findByRefOrThrow(ref);
    if (!trip.vipProviderId) {
      throw new BadRequestException('This booking has no VIP M&G service.');
    }
    const provider = await this.prisma.vipProvider.findUnique({
      where: { id: trip.vipProviderId },
      include: { rates: { select: { airportIata: true } } },
    });
    if (!provider) throw new NotFoundException('VIP M&G provider not found.');

    let attachment:
      { filename: string; content: Buffer; contentType: string } | undefined;
    if (trip.nameboardUrl?.startsWith(`${NAMEBOARD_URL_PREFIX}/`)) {
      const filename = basename(trip.nameboardUrl);
      const stored = await this.storage.get(
        `${NAMEBOARD_KEY_PREFIX}/${filename}`,
      );
      const chunks: Buffer[] = [];
      for await (const chunk of stored.stream)
        chunks.push(Buffer.from(chunk as Uint8Array));
      attachment = {
        filename: `nameboard-${trip.ref}${extname(filename)}`,
        content: Buffer.concat(chunks),
        contentType: stored.contentType,
      };
    }
    return {
      trip,
      provider: {
        name: provider.name,
        email: provider.email,
        phone: provider.phone,
        airports: provider.rates.map((r) => r.airportIata),
      },
      attachment,
    };
  }

  /** The WhatsApp copy of a partner email: who it reached, or why it did not. */
  private async sendPartnerWhatsapp(
    trip: Parameters<TripsService['resolvePartnerWhatsapp']>[0],
    dto: SendSubcontractEmailDto,
    linksText: string,
  ): Promise<{ whatsappTo: string | null; whatsappWarning: string | null }> {
    const phone = (await this.resolvePartnerWhatsapp(trip, dto.partnerRef))
      ?.phone;
    if (!phone || !this.notifications.enabled)
      return { whatsappTo: null, whatsappWarning: null };
    try {
      await this.notifications.send(
        phone,
        buildPartnerWhatsapp(dto.subject, dto.body, linksText),
      );
      return { whatsappTo: phone, whatsappWarning: null };
    } catch (err) {
      return {
        whatsappTo: null,
        whatsappWarning: `the WhatsApp message to ${phone} failed to send: ${(err as Error).message}`,
      };
    }
  }

  /**
   * Who a partner is reached through on WhatsApp: their driver, on their own
   * phone else the company's mobile; without a driver, the company's mobile.
   * Never the landline. The counterpart of resolvePartnerEmail.
   */
  private async resolvePartnerWhatsapp(
    trip: Pick<TripWithRelations, 'partner' | 'directPartner'>,
    partnerRefOverride?: string,
  ): Promise<{ name: string; phone: string | null } | null> {
    const driver = partnerRefOverride
      ? await this.prisma.driver.findUnique({
          where: { ref: partnerRefOverride },
          include: { partner: true },
        })
      : trip.partner;
    if (driver) {
      return {
        name: driverDisplayName(driver),
        phone: driver.phone ?? driver.partner?.mobile ?? null,
      };
    }
    const company = partnerRefOverride ? null : trip.directPartner;
    return (
      company && {
        name: company.companyName || company.contactName,
        phone: company.mobile,
      }
    );
  }

  /** Who an assignment email is for, as the signed link names them: the partner driver, else the partner company. */
  private partnerKeyFor(
    trip: {
      partner: { ref: string } | null;
      directPartner: { ref: string } | null;
      partnerDeclinedAt?: Date | null;
      partnerDeclinedRef?: string | null;
    },
    partnerRefOverride?: string,
  ): string | null {
    return (
      partnerRefOverride ??
      trip.partner?.ref ??
      trip.directPartner?.ref ??
      // declined: the partner was taken off, the old links still name them
      (trip.partnerDeclinedAt ? (trip.partnerDeclinedRef ?? null) : null)
    );
  }

  /** The partner company's name for the Decline draft's signature. */
  private async partnerDisplayName(
    trip: {
      partner: {
        ref: string;
        firstName: string | null;
        lastName: string | null;
        company: string | null;
        partner: { companyName: string | null; contactName: string } | null;
      } | null;
      directPartner: { companyName: string | null; contactName: string } | null;
      partnerDeclinedAt?: Date | null;
      partnerDeclinedRef?: string | null;
    },
    partnerRefOverride?: string,
  ): Promise<string> {
    if (
      !partnerRefOverride &&
      !trip.partner &&
      !trip.directPartner &&
      trip.partnerDeclinedAt &&
      trip.partnerDeclinedRef
    ) {
      const ref = trip.partnerDeclinedRef;
      const asCompany = await this.prisma.partner.findUnique({
        where: { ref },
      });
      if (asCompany) return asCompany.companyName || asCompany.contactName;
      partnerRefOverride = ref;
    }
    const driver = partnerRefOverride
      ? await this.prisma.driver.findUnique({
          where: { ref: partnerRefOverride },
          include: { partner: true },
        })
      : trip.partner;
    const company = driver?.partner ?? trip.directPartner;
    return (
      company?.companyName ||
      company?.contactName ||
      (driver ? driverLabel(driver) : 'Partner')
    );
  }

  /**
   * What a partner sees when they open the "Confirm booking" / "Decline" link:
   * the booking and a button. Opening a link changes nothing (mail scanners
   * follow every link) — only the button's POST does.
   */
  async partnerLinkPreview(
    ref: string,
    token: string,
  ): Promise<{
    state: 'ready' | 'already' | 'declined' | 'invalid';
    trip?: { ref: string; pickup: string };
  }> {
    const trip = await this.prisma.trip.findUnique({
      where: { ref },
      include: TRIP_INCLUDE,
    });
    if (!trip || !this.partnerLinkValid(trip, token))
      return { state: 'invalid' };
    const confirmed =
      !trip.partnerDeclinedAt &&
      trip.steps.some((s) => s.step === TripStepKind.ACCEPTED);
    return {
      state: trip.partnerDeclinedAt
        ? 'declined'
        : confirmed
          ? 'already'
          : 'ready',
      trip: {
        ref: trip.ref,
        pickup: `${trip.pickupLocation} — ${DateTime.fromJSDate(trip.pickupAt)
          .setZone(trip.timezone ?? 'utc')
          .toFormat('dd/MM/yyyy HH:mm')}`,
      },
    };
  }

  /**
   * The booking becomes "Confirmed" (the ACCEPTED step) — what the partner's
   * click means. A decline is final, though: a partner who declined and then
   * clicks Confirm changes nothing in Cockpit, they get a pre-filled email to
   * tell the dispatcher they can take the job after all, and the dispatcher
   * decides whether to assign it to them.
   */
  async confirmByPartnerLink(
    ref: string,
    token: string,
  ): Promise<
    | { outcome: 'confirmed' | 'already' | 'invalid' }
    | { outcome: 'declined'; mailto: string }
  > {
    const trip = await this.prisma.trip.findUnique({
      where: { ref },
      include: TRIP_INCLUDE,
    });
    if (!trip || !this.partnerLinkValid(trip, token))
      return { outcome: 'invalid' };
    if (trip.partnerDeclinedAt) {
      const company = await this.company.get();
      return {
        outcome: 'declined',
        mailto: buildAvailableMailto({
          to: this.config.get('PARTNER_MAILER_FROM', { infer: true }),
          tripRef: trip.ref,
          companyName: company.name ?? null,
          partnerName: await this.partnerDisplayName(trip),
        }),
      };
    }
    const reached = currentStep(trip.steps);
    if (
      reached &&
      TRIP_STEP_ORDER.indexOf(reached) >= TRIP_STEP_ORDER.indexOf('ACCEPTED')
    ) {
      return { outcome: 'already' };
    }
    await this.stampStep(trip.id, TripStepKind.ACCEPTED);
    this.realtime.emitTripChanged(trip.ref);
    return { outcome: 'confirmed' };
  }

  /**
   * The partner declined: the booking shows as Declined (red, to be
   * reassigned) and the page they land on opens their mail client on the
   * pre-filled reply to the dispatch mailbox.
   */
  async declineByPartnerLink(
    ref: string,
    token: string,
  ): Promise<{ mailto: string } | null> {
    const trip = await this.prisma.trip.findUnique({
      where: { ref },
      include: TRIP_INCLUDE,
    });
    if (!trip || !this.partnerLinkValid(trip, token)) return null;
    if (!trip.partnerDeclinedAt) {
      await this.prisma.trip.update({
        where: { id: trip.id },
        // The declining partner comes off the booking (it goes back to "to
        // assign"), but is remembered so their links still resolve.
        data: {
          partnerDeclinedAt: new Date(),
          partnerDeclinedRef:
            trip.partner?.ref ?? trip.directPartner?.ref ?? null,
          partnerDeclinedRegNbr: trip.fleetVehicle?.regNbr ?? null,
          partnerId: null,
          directPartnerId: null,
          fleetVehicleId: null,
        },
      });
      this.realtime.emitTripChanged(trip.ref);
    }
    const company = await this.company.get();
    return {
      mailto: buildDeclineMailto({
        to: this.config.get('PARTNER_MAILER_FROM', { infer: true }),
        tripRef: trip.ref,
        companyName: company.name ?? null,
        partnerName: await this.partnerDisplayName(trip),
      }),
    };
  }

  private async chauffeurTrip(ref: string, token: string) {
    const trip = await this.prisma.trip.findUnique({
      where: { ref },
      include: TRIP_INCLUDE,
    });
    const secret = this.config.get('PARTNER_LINK_SECRET', { infer: true });
    const key = trip ? this.partnerKeyFor(trip) : null;
    if (
      !trip ||
      !secret ||
      !key ||
      trip.assignmentCancelled ||
      !verifyPartnerLink(secret, ref, `${key}:track`, '', token)
    ) {
      return null;
    }
    return trip;
  }

  /**
   * What the chauffeur tracking page shows; for a trip cancelled since the
   * link went out, its card marked cancelled; null when the link is not valid
   * (any more).
   */
  async chauffeurView(
    ref: string,
    token: string,
  ): Promise<ChauffeurView | null> {
    const pickupTime = (at: Date, zone: string | null) =>
      DateTime.fromJSDate(at, { zone: zone ?? 'utc' }).toFormat(
        "dd/MM/yyyy 'at' HH:mm '(local time)'",
      );
    const trip = await this.chauffeurTrip(ref, token);
    if (trip) {
      const pickup = this.publicTrip(trip, true);
      return {
        ref: trip.ref,
        pickupTime: pickupTime(trip.pickupAt, trip.timezone),
        passenger: trip.passengerName,
        paxCount: trip.paxCount ?? null,
        sticker: trip.sticker,
        pickup: trip.pickupLocation,
        dropoff: trip.dropoffLocation ?? null,
        vehicle: pickup.vehicleTypeName ?? null,
        instructions: trip.instructions ?? null,
        travel: pickup.travel,
        done: pickup.steps.map((s) => s.step),
        cancelled: false,
      };
    }
    const card = await this.cancelledCardFor(ref, token);
    if (!card) return null;
    return {
      ref: card.ref,
      pickupTime: pickupTime(card.pickupAt, card.timezone),
      passenger: card.passengerName,
      paxCount: card.paxCount,
      sticker: null,
      pickup: card.pickupLocation,
      dropoff: card.dropoffLocation,
      vehicle: card.vehicleTypeName,
      instructions: null,
      travel: null,
      done: [],
      cancelled: true,
    };
  }

  /** The card of a cancelled trip this chauffeur link was signed for, if any. */
  private async cancelledCardFor(ref: string, token: string) {
    const secret = this.config.get('PARTNER_LINK_SECRET', { infer: true });
    if (!secret) return null;
    const cards = await this.prisma.cancelledTripCard.findMany({
      where: { ref, partnerKey: { not: null } },
      orderBy: { cancelledAt: 'desc' },
    });
    return (
      cards.find((card) =>
        verifyPartnerLink(secret, ref, `${card.partnerKey}:track`, '', token),
      ) ?? null
    );
  }

  async chauffeurStep(
    ref: string,
    token: string,
    step: string,
    point: GpsPointDto = {},
  ): Promise<boolean> {
    const trip = await this.chauffeurTrip(ref, token);
    if (!trip) return false;
    if (!CHAUFFEUR_FLOW.some((f) => f.step === step)) {
      throw new BadRequestException('Unknown step');
    }
    try {
      await this.notify(ref, step as DriverStep, point);
    } catch (err) {
      // The chauffeur's tap must count even when the WhatsApp to the booking's
      // contact cannot go out (no number, messaging not configured): record the
      // step, and let the dispatcher see it live.
      this.logger.warn(
        `Chauffeur step ${step} on ${ref}: contact not notified (${(err as Error).message})`,
      );
      await this.stampStep(trip.id, TripStepKind[step as DriverStep], point);
      this.realtime.emitTripChanged(ref);
    }
    return true;
  }

  /** A position from the partner chauffeur page: stored during the mission only, the page is told nothing. */
  async chauffeurPosition(
    ref: string,
    token: string,
    point: GpsPointDto,
  ): Promise<boolean> {
    const trip = await this.chauffeurTrip(ref, token);
    if (!trip) return false;
    if (point.lat !== undefined && point.lng !== undefined) {
      await this.positions.record(trip, point, false, PositionSource.LINK);
    }
    return true;
  }

  private partnerLinkValid(
    trip: Parameters<typeof driverFingerprint>[0] & {
      ref: string;
      assignmentCancelled: boolean;
      partner: { ref: string } | null;
      directPartner: { ref: string } | null;
      partnerDeclinedAt?: Date | null;
      partnerDeclinedRef?: string | null;
      partnerDeclinedRegNbr?: string | null;
    },
    token: string,
  ): boolean {
    const secret = this.config.get('PARTNER_LINK_SECRET', { infer: true });
    const key = this.partnerKeyFor(trip);
    if (!secret || !key || trip.assignmentCancelled) return false;
    // After a decline the vehicle is gone from the booking: check the link
    // against the vehicle it was sent with.
    const sentTrip =
      trip.partnerDeclinedAt && !trip.partner && !trip.directPartner
        ? {
            ...trip,
            fleetVehicle: trip.partnerDeclinedRegNbr
              ? { regNbr: trip.partnerDeclinedRegNbr }
              : null,
          }
        : trip;
    return verifyPartnerLink(
      secret,
      trip.ref,
      key,
      driverFingerprint(sentTrip),
      token,
    );
  }

  /**
   * The partner's own email.
   *
   * Once the assigned partner driver has been attached to a real Partner
   * record (Driver.partnerId — see the Partner-companies feature), that
   * company's own contact email is what actually gets notified, since that's
   * who the "Send" step in the new preview-and-send flow addresses — the
   * driver's personal email is only a fallback for one not yet migrated.
   *
   * A booking can also be farmed out straight to a Partner *company* with no
   * driver of theirs picked (Trip.directPartnerId — see TRIP_INCLUDE's note
   * on directPartner). That case has no Driver.partner relation to walk at
   * all, so it falls back to the trip's own directPartner once the
   * driver-based lookup above comes up empty. Only applies when no override
   * was requested — an override always names a specific driver, so it never
   * makes sense to fall back to the trip's unrelated direct partner.
   *
   * The legacy fell back to any other record of the same company when the
   * chosen partner had none (common.js:2636) — because its data allowed an
   * emailless partner. v2's assertValidDriverFields does not: an email is
   * required as soon as Company is set, whether or not the record carries a
   * name. So that fallback would be unreachable and is not ported. Null is
   * still possible, since partnerRef is not required to point at a partner:
   * an internal driver has no email obligation.
   */
  private async resolvePartnerEmail(
    trip: {
      partner: {
        email: string | null;
        partner: { email: string } | null;
      } | null;
      directPartner: { email: string } | null;
    },
    partnerRefOverride?: string,
  ): Promise<string | null> {
    const partner = partnerRefOverride
      ? await this.prisma.driver.findUnique({
          where: { ref: partnerRefOverride },
          include: { partner: true },
        })
      : trip.partner;
    const driverBased = partner?.partner?.email ?? partner?.email ?? null;
    if (driverBased) return driverBased;
    return partnerRefOverride ? null : (trip.directPartner?.email ?? null);
  }

  private async findByRefOrThrow(ref: string) {
    const trip = await this.prisma.trip.findUnique({
      where: { ref },
      include: TRIP_INCLUDE,
    });
    if (!trip) throw new NotFoundException('Trip not found');
    return trip;
  }
}
