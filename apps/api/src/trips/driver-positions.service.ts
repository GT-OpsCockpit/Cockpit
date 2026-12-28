import { Injectable } from '@nestjs/common';
import {
  currentStep,
  driverLabel,
  isOnMission,
  missionWindow,
  positionAlert,
  MISSION_LEAD_MS,
  MISSION_MAX_AFTER_PICKUP_MS,
  TRAIL_RETENTION_MS,
} from '@cockpit/shared';
import { PrismaService } from '../prisma/prisma.service';
import { PositionSource, TripStepKind } from '../../generated/prisma/enums';
import type { LiveMapEntryEntity, PositionEntity } from './dto/live-map.entity';

/** What isOnMission needs to know of a trip. */
interface MissionTrip {
  id: string;
  pickupAt: Date;
  assignmentCancelled: boolean;
  steps: { step: TripStepKind }[];
}

const ASSIGNEE_INCLUDE = (now: Date) => ({
  appSessions: {
    // A driver signed in on their web link sends no position: no alert for them.
    where: { expiresAt: { gt: now }, viaLink: false },
    select: { id: true },
    take: 1,
  },
});

/**
 * Drivers' positions during a mission, the trail of a booking and the dispatch
 * Live map — docs/feature-requests/driver-gps-tracking.md. The rules (window,
 * alert delay, retention) live in @cockpit/shared/business/driver-tracking.
 */
@Injectable()
export class DriverPositionsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Stores a position (or "location off") if the trip is on a mission now;
   * returns whether it is, so the app knows to keep sending. The trail older
   * than the retention period goes at the same time.
   */
  async record(
    trip: MissionTrip,
    point: { lat?: number; lng?: number },
    locationOff: boolean,
    source: PositionSource,
  ): Promise<boolean> {
    const now = new Date();
    if (!isOnMission(trip, now)) return false;
    const hasPoint = point.lat !== undefined && point.lng !== undefined;
    await this.prisma.$transaction([
      this.prisma.driverPosition.deleteMany({
        where: { at: { lt: new Date(now.getTime() - TRAIL_RETENTION_MS) } },
      }),
      this.prisma.driverPosition.create({
        data: {
          tripId: trip.id,
          lat: hasPoint ? point.lat : null,
          lng: hasPoint ? point.lng : null,
          locationOff,
          source,
        },
      }),
    ]);
    return true;
  }

  /** The trip's trail, oldest first (positions with coordinates only). */
  async trail(tripId: string): Promise<PositionEntity[]> {
    const rows = await this.prisma.driverPosition.findMany({
      where: { tripId, lat: { not: null }, lng: { not: null } },
      orderBy: { at: 'asc' },
      select: { lat: true, lng: true, at: true },
    });
    return rows.map((r) => ({ lat: r.lat!, lng: r.lng!, at: r.at }));
  }

  /** Every trip on a mission now, with its driver's last position and alert state. */
  async liveMap(now = new Date()): Promise<LiveMapEntryEntity[]> {
    const trips = await this.prisma.trip.findMany({
      where: {
        assignmentCancelled: false,
        pickupAt: {
          gte: new Date(now.getTime() - MISSION_MAX_AFTER_PICKUP_MS),
          lte: new Date(now.getTime() + MISSION_LEAD_MS),
        },
        AND: [
          { steps: { some: { step: TripStepKind.ACCEPTED } } },
          { steps: { none: { step: TripStepKind.DROPPED } } },
        ],
      },
      include: {
        driver: { include: ASSIGNEE_INCLUDE(now) },
        partner: { include: ASSIGNEE_INCLUDE(now) },
        directPartner: true,
        steps: true,
        positions: { orderBy: { at: 'desc' }, take: 1 },
      },
      orderBy: { pickupAt: 'asc' },
    });

    return Promise.all(
      trips
        .filter((trip) => isOnMission(trip, now))
        .map(async (trip) => {
          const assignee = trip.driver ?? trip.partner;
          const last = trip.positions[0] ?? null;
          const mode =
            last?.source === PositionSource.APP ||
            (assignee?.appSessions.length ?? 0) > 0
              ? 'APP'
              : 'LINK';
          const accepted = trip.steps.find(
            (s) => s.step === TripStepKind.ACCEPTED,
          )!;
          const windowFrom = missionWindow(trip.pickupAt).from;
          const missionStart =
            accepted.occurredAt > windowFrom ? accepted.occurredAt : windowFrom;
          const located =
            last?.lat != null
              ? last
              : await this.prisma.driverPosition.findFirst({
                  where: { tripId: trip.id, lat: { not: null } },
                  orderBy: { at: 'desc' },
                });
          return {
            ref: trip.ref,
            driverName: assignee
              ? driverLabel(assignee)
              : (trip.directPartner?.companyName ??
                trip.directPartner?.contactName ??
                ''),
            step: currentStep(trip.steps),
            pickupAt: trip.pickupAt,
            timezone: trip.timezone,
            pickupLocation: trip.pickupLocation,
            mode,
            state: positionAlert({ mode, last, missionStart }, now),
            position: located
              ? { lat: located.lat!, lng: located.lng!, at: located.at }
              : null,
          } satisfies LiveMapEntryEntity;
        }),
    );
  }
}
