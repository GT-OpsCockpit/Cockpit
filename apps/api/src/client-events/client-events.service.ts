import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  clientDisplayName,
  driverDisplayName,
  eventStatus,
} from '@cockpit/shared';
import { PrismaService } from '../prisma/prisma.service';
import { RefCounterService } from '../common/ref-counter/ref-counter.service';
import { assertRequiredFields } from '../common/business/assert-required-fields';
import {
  outsideEventWindowFilter,
  todayUtcMidnight,
} from '../common/business/assignability';
import { can } from '../common/permissions/permissions';
import type { AuthenticatedUser } from '../common/guards/session-auth.guard';
import { OkResponseEntity } from '../common/dto/ok-response.entity';
import type { EnvironmentVariables } from '../config/env.validation';
import { billingTotals } from '../invoices/billing-totals';
import { TripStepKind } from '../../generated/prisma/enums';
import type { Prisma } from '../../generated/prisma/client';
import {
  ClientEventPlaceDto,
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

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 20;

const EVENT_INCLUDE = {
  client: true,
  places: { orderBy: { position: 'asc' } },
} as const satisfies Prisma.ClientEventInclude;

type EventWithRelations = Prisma.ClientEventGetPayload<{
  include: typeof EVENT_INCLUDE;
}>;

const toEntity = (event: EventWithRelations): ClientEventEntity => ({
  ...event,
  client: { ...event.client, name: clientDisplayName(event.client) },
});

const sameDay = (stored: Date, day: string) =>
  stored.toISOString().slice(0, 10) === day;

function placeData(place: ClientEventPlaceDto, position: number) {
  return {
    countryCode: place.countryCode,
    area: place.area.trim(),
    startDate: new Date(place.startDate),
    endDate: new Date(place.endDate),
    position,
  };
}

/** The events run for clients — docs/feature-requests/client-events.md. */
@Injectable()
export class ClientEventsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly refCounter: RefCounterService,
    private readonly config: ConfigService<EnvironmentVariables, true>,
  ) {}

  async list(query: ListClientEventsQueryDto): Promise<ClientEventListEntity> {
    const today = todayUtcMidnight();
    const and: Prisma.ClientEventWhereInput[] = [];
    for (const token of (query.search ?? '').trim().split(/\s+/)) {
      if (!token) continue;
      const has = { contains: token, mode: 'insensitive' } as const;
      and.push({
        OR: [
          { ref: has },
          { name: has },
          {
            client: {
              OR: [
                { company: has },
                { contactFirstName: has },
                { contactLastName: has },
              ],
            },
          },
        ],
      });
    }
    if (query.clientRef) and.push({ client: { ref: query.clientRef } });
    if (query.status === 'validated') and.push({ validatedAt: { not: null } });
    else if (query.status) and.push({ validatedAt: null });
    if (query.status === 'to-validate') {
      and.push({ places: { none: { endDate: { gte: today } } } });
    }
    const area = query.area?.trim();
    if (query.countryCode || area || query.notEnded) {
      and.push({
        places: {
          some: {
            ...(query.countryCode && { countryCode: query.countryCode }),
            ...(area && { area: { equals: area, mode: 'insensitive' } }),
            ...(query.notEnded && { endDate: { gte: today } }),
          },
        },
      });
    }

    const where = { AND: and };
    const page = query.page ?? DEFAULT_PAGE;
    const limit = query.limit ?? DEFAULT_LIMIT;
    const [events, total] = await Promise.all([
      this.prisma.clientEvent.findMany({
        where,
        include: EVENT_INCLUDE,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.clientEvent.count({ where }),
    ]);
    return { data: events.map(toEntity), total, page, limit };
  }

  async create(
    dto: CreateClientEventDto,
    user: AuthenticatedUser,
  ): Promise<ClientEventEntity> {
    const name = this.checked(dto);
    this.assertMayStart(
      dto.places.map((p) => p.startDate),
      user,
    );
    const client = await this.prisma.client.findUnique({
      where: { ref: dto.clientRef },
    });
    if (!client) {
      throw new BadRequestException(
        'clientRef is required and must match an existing account.',
      );
    }
    const seq = await this.refCounter.next(`event:${client.ref}`);
    const event = await this.prisma.clientEvent.create({
      data: {
        ref: `${client.ref}-E${String(seq).padStart(3, '0')}`,
        clientId: client.id,
        name,
        places: { create: dto.places.map(placeData) },
      },
      include: EVENT_INCLUDE,
    });
    return toEntity(event);
  }

  async update(
    ref: string,
    dto: UpdateClientEventDto,
    user: AuthenticatedUser,
  ): Promise<ClientEventEntity> {
    const event = await this.findOrThrow(ref);
    if (event.validatedAt) {
      throw new BadRequestException(
        'This event has been validated for invoicing: reopen it to edit it.',
      );
    }
    const name = this.checked(dto);
    const stored = new Map(event.places.map((p) => [p.id, p]));
    if (dto.places.some((p) => p.id && !stored.has(p.id))) {
      throw new BadRequestException(
        'One of the places is no longer on this event — reopen it.',
      );
    }
    // Only a date being set now: an event already under way stays editable.
    this.assertMayStart(
      dto.places
        .filter(
          (p) => !p.id || !sameDay(stored.get(p.id)!.startDate, p.startDate),
        )
        .map((p) => p.startDate),
      user,
    );

    const kept = dto.places.flatMap((p) => (p.id ? [p.id] : []));
    // A driver or a vehicle is linked to the place where it is based: neither
    // removing that place nor moving it elsewhere may leave it behind.
    const left = event.places
      .filter((before) => {
        const after = dto.places.find((p) => p.id === before.id);
        return (
          !after ||
          after.countryCode !== before.countryCode ||
          after.area.trim().toLowerCase() !== before.area.trim().toLowerCase()
        );
      })
      .map((p) => p.id);
    await this.assertNobodyLinked(left);

    await this.prisma.$transaction([
      this.prisma.clientEventPlace.deleteMany({
        where: { eventId: event.id, id: { notIn: kept } },
      }),
      ...dto.places.map((place, i) =>
        place.id
          ? this.prisma.clientEventPlace.update({
              where: { id: place.id },
              data: placeData(place, i),
            })
          : this.prisma.clientEventPlace.create({
              data: { ...placeData(place, i), eventId: event.id },
            }),
      ),
      this.prisma.clientEvent.update({ where: { ref }, data: { name } }),
    ]);
    return toEntity(await this.findOrThrow(ref));
  }

  async delete(ref: string): Promise<OkResponseEntity> {
    const event = await this.findOrThrow(ref);
    if (await this.prisma.trip.count({ where: { eventId: event.id } })) {
      throw new BadRequestException(
        'This event has bookings and cannot be deleted.',
      );
    }
    await this.assertNobodyLinked(event.places.map((p) => p.id));
    await this.prisma.clientEvent.delete({ where: { ref } });
    return { ok: true };
  }

  async overview(ref: string): Promise<ClientEventOverviewEntity> {
    const event = await this.findOrThrow(ref);
    const trips = await this.prisma.trip.findMany({
      where: { eventId: event.id },
      include: { extras: true, steps: true },
    });
    // The same rule as Invoicing's Pending list (trip-window.ts, `unbilled`).
    const billable = trips.filter(
      (t) =>
        !t.partnerDeclinedAt &&
        (t.assignmentCancelled ||
          t.steps.some((s) => s.step === TripStepKind.DROPPED)),
    );
    const vatRate =
      this.config.get('DEFAULT_VAT_RATE_PERCENT', { infer: true }) / 100;
    return {
      event: toEntity(event),
      bookings: trips.length,
      billable: billable.length,
      unfinished: trips.length - billable.length,
      invoiced: trips.filter((t) => t.invoiced).length,
      ...billingTotals(billable, vatRate),
    };
  }

  async validate(ref: string): Promise<ClientEventEntity> {
    const event = await this.findOrThrow(ref);
    const today = todayUtcMidnight().toISOString().slice(0, 10);
    const status = eventStatus(event, today);
    if (status !== 'TO_VALIDATE') {
      throw new BadRequestException(
        status === 'VALIDATED'
          ? 'This event is already validated.'
          : 'This event is not over yet: it can be validated the day after its last date.',
      );
    }
    return this.setValidated(ref, new Date());
  }

  async reopen(ref: string): Promise<ClientEventEntity> {
    const event = await this.findOrThrow(ref);
    if (
      await this.prisma.trip.count({
        where: { eventId: event.id, invoiced: true },
      })
    ) {
      throw new BadRequestException(
        'Some bookings of this event are already invoiced: correct the invoice first.',
      );
    }
    return this.setValidated(ref, null);
  }

  private async setValidated(ref: string, validatedAt: Date | null) {
    return toEntity(
      await this.prisma.clientEvent.update({
        where: { ref },
        data: { validatedAt },
        include: EVENT_INCLUDE,
      }),
    );
  }

  /**
   * Dormant Events drivers and vehicles that could be relinked to this Event.
   *
   * A venue or a region often hosts a returning event — the same Gala every
   * year — and the crew set up for last year's edition is still on file,
   * scoped to it and therefore inactive. The legacy offered to relink them in
   * one step right after the new event was created, rather than
   * having them re-entered from scratch (offerEventReactivation,
   * common.js:3912).
   *
   * A candidate is: an Events record based where this Event happens, still
   * scoped to a *different* Event, and currently outside that Event's dates.
   * Matched on the record's own Country/Area, which since the §4.3 port is
   * the same thing as its event link's location (see EventLinkService).
   */
  async listReactivationCandidates(
    ref: string,
  ): Promise<ReactivationCandidatesEntity> {
    const event = await this.findOrThrow(ref);

    const where = {
      active: true,
      OR: event.places.map((p) => ({
        countryCode: p.countryCode,
        area: { equals: p.area, mode: 'insensitive' as const },
      })),
      AND: [
        { eventPlace: { is: { eventId: { not: event.id } } } },
        outsideEventWindowFilter(todayUtcMidnight()),
      ],
    };

    const [drivers, fleetVehicles] = await Promise.all([
      this.prisma.driver.findMany({
        where,
        include: { eventPlace: { include: { event: true } } },
        orderBy: { ref: 'asc' },
      }),
      this.prisma.fleetVehicle.findMany({
        where,
        include: {
          eventPlace: { include: { event: true } },
          category: true,
        },
        orderBy: { ref: 'asc' },
      }),
    ]);

    const previous = ({ event }: { event: { ref: string; name: string } }) => ({
      previousEventRef: event.ref,
      previousEventName: event.name,
    });

    return {
      drivers: drivers.map((d) => ({
        ref: d.ref,
        label: driverDisplayName(d),
        ...previous(d.eventPlace!),
      })),
      fleetVehicles: fleetVehicles.map((v) => ({
        ref: v.ref,
        label: `${v.regNbr} (${v.category.name})`,
        ...previous(v.eventPlace!),
      })),
    };
  }

  /**
   * Relinks the chosen candidates to this Event. One transaction rather than
   * the legacy's N sequential PUTs, so a half-applied batch can't happen.
   * Only records listReactivationCandidates would have offered are accepted —
   * the refs come from a form, so they are re-checked, not trusted.
   */
  async reactivate(
    ref: string,
    dto: ReactivateDto,
  ): Promise<ReactivateResponseEntity> {
    const { places } = await this.findOrThrow(ref);
    const candidates = await this.listReactivationCandidates(ref);

    const keep = (asked: string[] | undefined, offered: { ref: string }[]) => {
      const allowed = new Set(offered.map((c) => c.ref));
      const requested = asked ?? [];
      const kept = requested.filter((r) => allowed.has(r));
      if (kept.length !== requested.length) {
        throw new BadRequestException(
          'One of the selected records can no longer be relinked to this Event — reopen the list.',
        );
      }
      return kept;
    };

    const driverRefs = keep(dto.driverRefs, candidates.drivers);
    const fleetVehicleRefs = keep(
      dto.fleetVehicleRefs,
      candidates.fleetVehicles,
    );
    // Each to the place where it is based; the first one when the event comes
    // back there twice, hence written last.
    await this.prisma.$transaction(
      [...places].reverse().flatMap((place) => {
        const based = {
          countryCode: place.countryCode,
          area: { equals: place.area, mode: 'insensitive' as const },
        };
        const data = {
          eventCountry: place.countryCode,
          eventArea: place.area,
          eventPlaceId: place.id,
        };
        return [
          this.prisma.driver.updateMany({
            where: { ref: { in: driverRefs }, ...based },
            data,
          }),
          this.prisma.fleetVehicle.updateMany({
            where: { ref: { in: fleetVehicleRefs }, ...based },
            data,
          }),
        ];
      }),
    );

    return {
      ok: true,
      drivers: driverRefs.length,
      fleetVehicles: fleetVehicleRefs.length,
    };
  }

  private async findOrThrow(ref: string): Promise<EventWithRelations> {
    const event = await this.prisma.clientEvent.findUnique({
      where: { ref },
      include: EVENT_INCLUDE,
    });
    if (!event) throw new NotFoundException('Event not found');
    return event;
  }

  /** The trimmed name, once everything the event needs is there. */
  private checked(dto: UpdateClientEventDto): string {
    const name = dto.name.trim();
    if (!name) throw new BadRequestException('Event name is required.');
    for (const place of dto.places) {
      assertRequiredFields('eventPlace', { ...place });
    }
    return name;
  }

  /** The legacy's Owner password on an event in the past (events.html:437-444) — see docs/agents/permissions.md. */
  private assertMayStart(startDates: string[], user: AuthenticatedUser): void {
    const today = todayUtcMidnight().toISOString().slice(0, 10);
    if (
      startDates.some((day) => day < today) &&
      !can(user, 'event:create-past')
    ) {
      throw new ForbiddenException(
        'An event with a past start date requires the Admin role.',
      );
    }
  }

  private async assertNobodyLinked(placeIds: string[]): Promise<void> {
    const where = { eventPlaceId: { in: placeIds } };
    const linked =
      (await this.prisma.driver.count({ where })) +
      (await this.prisma.fleetVehicle.count({ where }));
    if (linked > 0) {
      throw new BadRequestException(
        'Drivers or vehicles are reserved for this place: change them first.',
      );
    }
  }
}
