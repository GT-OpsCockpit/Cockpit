import { ClientEventBaseEntity } from '../../client-events/dto/client-event.entity';
import { VipCancellationEntity } from './vip-email.entity';
import { CancelNoticeEntity } from './subcontract-email.entity';
import { ApiProperty } from '@nestjs/swagger';
import {
  Service,
  Billing,
  CancellationFee,
  TripStepKind,
} from '../../../generated/prisma/enums';
import { ClientBaseEntity } from '../../clients/dto/client.entity';
import { DriverBaseEntity } from '../../drivers/dto/driver.entity';
import { PartnerBaseEntity } from '../../partners/dto/partner.entity';
import { VehicleTypeEntity } from '../../fleet/dto/vehicle-type.entity';
import type { Prisma } from '../../../generated/prisma/client';

export class TripStepEntity {
  id: string;
  tripId: string;
  step: TripStepKind;
  occurredAt: Date;
  /** Where the driver was when validating the step; null = "No GPS". */
  @ApiProperty({ type: 'number', nullable: true })
  lat: number | null;
  @ApiProperty({ type: 'number', nullable: true })
  lng: number | null;
}

/** FleetVehicle as embedded on a Trip — only its `category` relation is included, unlike the fleet-vehicles module's own endpoints. */
export class TripFleetVehicleEntity {
  id: string;
  ref: string;
  categoryId: string;
  category: VehicleTypeEntity;
  regNbr: string;
  make: string;
  model: string;
  yearOfBuild: number;
  fourWD: boolean;
  nbPax: number;
  color: string;
  acronym: string | null;
  isLocal: boolean;
  countryCode: string | null;
  area: string | null;
  partnerCompany: string | null;
  driverId: string | null;
  eventsOnly: boolean;
  eventCountry: string | null;
  eventArea: string | null;
  eventPlaceId: string | null;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

/** One extra billed on a booking — without its partner payout, which an invoice never carries. */
export class TripExtraLineEntity {
  description: string;
  @ApiProperty({ type: 'string' })
  quantity: Prisma.Decimal;
  @ApiProperty({ type: 'string' })
  unitPriceEur: Prisma.Decimal;
  /** The unit price is gross (incl. VAT) rather than net. */
  incVat: boolean;
  /** 0.1, 0.2, or 0 for no VAT. */
  @ApiProperty({ type: 'string' })
  vatRate: Prisma.Decimal;
}

export class TripExtraEntity extends TripExtraLineEntity {
  /** What the sub-contracted partner is paid for it. */
  payout: TripExtraLineEntity | null;
}

/** Raw Trip record fields (no relations). */
export class TripBaseEntity {
  id: string;
  ref: string;
  countryCode: string | null;
  area: string | null;
  timezone: string | null;
  pickupAt: Date;
  pickupLocation: string;
  dropoffLocation: string | null;
  service: Service;
  hours: number | null;
  instructions: string | null;
  clientId: string;
  eventId: string | null;
  passengerName: string;
  sticker: string | null;
  pocName: string | null;
  pocPhone: string | null;
  pocEmail: string | null;
  tracking: boolean;
  emailConfirmation: boolean;
  clientConfirmationSentAt: Date | null;
  /** Pickup + driving time + margin; null when it can't be estimated. */
  estimatedEndAt: Date | null;
  paxCount: number | null;
  vehicleTypeId: string | null;
  fleetVehicleId: string | null;

  // Decimal fields serialize as a JSON string (Prisma's Decimal.toJSON());
  // the TS type keeps the real Decimal type, only the documented schema is
  // simplified to a nullable string.
  @ApiProperty({ type: 'string', nullable: true })
  priceEur: Prisma.Decimal | null;
  noVat: boolean;
  priceExVat: boolean;
  @ApiProperty({ type: 'string', nullable: true })
  partnerRateEur: Prisma.Decimal | null;
  partnerRateIncVat: boolean;

  driverId: string | null;
  billing: Billing | null;
  flightNumber: string | null;
  bufferTime: number | null;
  fboAddress: string | null;
  tailNbr: string | null;
  trainNumber: string | null;
  trainObservation: string | null;
  nameboard: string | null;
  nameboardUrl: string | null;
  pickupIata: string | null;
  dropoffIata: string | null;
  vipProviderId: string | null;
  luggageCount: number | null;
  /** The request went to the VIP M&G company. */
  vipEmailSentAt: Date | null;
  /** The VIP M&G company validated the service from the link in the email. */
  vipConfirmedAt: Date | null;
  vipMeetingPoint: string | null;
  vipContactPhone: string | null;
  partnerEmailBody: string | null;
  @ApiProperty({ type: 'string', nullable: true })
  vipPriceEur: Prisma.Decimal | null;
  vipPriceIncVat: boolean;
  @ApiProperty({ type: 'string', nullable: true })
  vipVatRate: Prisma.Decimal | null;
  subContractor: boolean;
  partnerId: string | null;
  directPartnerId: string | null;
  dispatched: boolean;
  invoiced: boolean;
  assignmentCancelled: boolean;
  assignmentCancelledAt: Date | null;
  /** The sub-contracted partner declined it (Decline button in their email) — shows as Declined, to be reassigned. */
  partnerDeclinedAt: Date | null;
  /** Edited since it was sent to its partner — shows "Updated - Send ?" until the updated email is sent. */
  partnerUpdatePending: boolean;
  cancellationFee: CancellationFee | null;
  createdAt: Date;
  updatedAt: Date;
}

/** A Trip with the relations every trips-module endpoint includes (client/driver/partner/vehicleType/fleetVehicle/steps). */
export class TripEntity extends TripBaseEntity {
  client: ClientBaseEntity;
  /** The client's event it belongs to, if any. */
  event: ClientEventBaseEntity | null;
  driver: DriverBaseEntity | null;
  partner: DriverBaseEntity | null;
  /** The Partner *company* this booking is farmed out to with no driver of theirs picked yet — see Trip.directPartnerId's comment. */
  directPartner: PartnerBaseEntity | null;
  vehicleType: VehicleTypeEntity | null;
  fleetVehicle: TripFleetVehicleEntity | null;
  steps: TripStepEntity[];
  extras: TripExtraEntity[];
}

/** create(): the booking, plus what could not be sent about it. */
export class CreatedTripEntity extends TripEntity {
  /** Set when the POC's WhatsApp or the client's confirmation email failed to send — the booking is saved either way. */
  notifyWarning: string | null;
}

export class UpdateTripResponseEntity {
  ok: boolean;
  trip: TripEntity;
  notifyWarning: string | null;
  /**
   * The save changed what a sub-contracted partner was sent (and not the
   * partner itself): the status went back to Sent and the form should open
   * the review-then-send screen with the "updated booking" email.
   */
  subcontractUpdateRequired: boolean;
  /**
   * The save took the booking away from a VIP Meet & Greet company that had
   * been sent the request: the cancellation to review, then send.
   */
  vipCancellation?: VipCancellationEntity | null;
  /** Whoever this save took the booking away from. */
  cancelNotice?: CancelNoticeEntity | null;
  /** An own driver had been sent this job, and it has changed (or changed hands): it is to be sent again. */
  driverSendRequired?: boolean;
}

/** cancelAssignment() either deletes the trip outright (free cancellation) or keeps it with the assignment cleared. */
export class CancelAssignmentResponseEntity {
  ok: boolean;
  deleted?: boolean;
  trip?: TripEntity;
  /** Set when the cancellation notice to the partner or VIP Meet & Greet company (email) or the partner's driver (WhatsApp) failed to send — the cancellation itself still went through. */
  notifyWarning?: string | null;
  /** Whoever had the job. */
  cancelNotice?: CancelNoticeEntity | null;
}

/** Shared response shape for advanceStep()/notify() — `skipped` is only present when tracking is off. */
export class TripActionResponseEntity {
  ok: boolean;
  trip: TripEntity;
  skipped?: boolean;
}
