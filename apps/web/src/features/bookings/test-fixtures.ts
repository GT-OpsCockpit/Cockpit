import { TripEntityBilling, TripEntityService } from '@cockpit/shared/api'
import type { ClientBaseEntity, ClientEventBaseEntity, DriverBaseEntity, TripEntity, TripExtraEntity, TripStepEntity, TripStepEntityStep } from '@cockpit/shared/api'

/** Shared builders for Bookings tests — both pure-logic (trip-status.test.ts) and component (*.test.tsx) specs. */

export function baseClient(overrides: Partial<ClientBaseEntity> = {}): ClientBaseEntity {
  return {
    id: 'client-1',
    ref: 'CI1',
    clientType: 'COMPANY',
    contactFirstName: null,
    contactLastName: null,
    company: 'Acme Corp',
    acronym: 'ACM',
    refPoOther: null,
    customerType: null,
    address: null,
    postalCode: null,
    city: null,
    countryCode: 'FR',
    vatNumber: null,
    email: null,
    accountingEmail: null,
    billing: TripEntityBilling.ACCOUNT,
    pocName: null,
    pocPhone: null,
    pocEmail: null,
    active: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

export function baseEvent(overrides: Partial<ClientEventBaseEntity> = {}): ClientEventBaseEntity {
  return {
    id: 'event-1',
    ref: 'CC1-E001',
    clientId: 'client-1',
    name: 'Grand Prix',
    validatedAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

export function baseDriver(overrides: Partial<DriverBaseEntity> = {}): DriverBaseEntity {
  return {
    id: 'driver-1',
    ref: 'D-FR-NI-XXX-001',
    countryCode: 'FR',
    firstName: 'Julien',
    lastName: 'Petit',
    phone: '+33698765432',
    company: null,
    partnerId: null,
    email: null,
    area: 'Local',
    eventsOnly: false,
    eventCountry: null,
    eventArea: null,
    eventPlaceId: null,
    active: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

export function step(step: TripStepEntityStep, occurredAt = '2026-01-01T00:00:00.000Z'): TripStepEntity {
  return { id: `step-${step}`, tripId: 'trip-1', step, occurredAt, lat: null, lng: null }
}

/** A stored extra: 2 × 50 € net at 10 % (100 net, 110 gross), with no payout unless given. */
export function baseExtra(overrides: Partial<TripExtraEntity> = {}): TripExtraEntity {
  return { description: 'Waiting time', quantity: '2', unitPriceEur: '50', incVat: false, vatRate: '0.1', payout: null, ...overrides }
}

export function baseTrip(overrides: Partial<TripEntity> = {}): TripEntity {
  return {
    priceEur: null,
    noVat: false,
    priceExVat: true,
    partnerRateEur: null,
    partnerRateIncVat: false,
    client: baseClient(),
    event: null,
    eventId: null,
    driver: null,
    partner: null,
    directPartner: null,
    vehicleType: null,
    fleetVehicle: null,
    steps: [],
    extras: [],
    id: 'trip-1',
    ref: 'R-CI1-26-1',
    countryCode: 'FR',
    area: 'Nice',
    timezone: 'Europe/Paris',
    pickupAt: '2026-09-01T10:00:00.000Z',
    pickupLocation: 'Nice Airport',
    dropoffLocation: 'Hotel Negresco',
    service: TripEntityService.TSF,
    hours: null,
    instructions: null,
    clientId: 'client-1',
    passengerName: 'Jane Doe',
    sticker: null,
    pocName: null,
    pocPhone: null,
    pocEmail: null,
    tracking: true,
    emailConfirmation: false,
    clientConfirmationSentAt: null,
    estimatedEndAt: null,
    paxCount: 1,
    vehicleTypeId: null,
    fleetVehicleId: null,
    driverId: null,
    billing: TripEntityBilling.ACCOUNT,
    flightNumber: null,
    bufferTime: null,
    fboAddress: null,
    tailNbr: null,
    nameboard: null,
    nameboardUrl: null,
    vipProviderId: null,
    luggageCount: null,
    vipEmailSentAt: null,
    vipConfirmedAt: null,
    vipMeetingPoint: null,
    vipContactPhone: null,
    partnerEmailBody: null,
    vipPriceEur: null,
    vipPriceIncVat: false,
    vipVatRate: null,
    pickupIata: null,
    dropoffIata: null,
    subContractor: false,
    partnerId: null,
    directPartnerId: null,
    dispatched: false,
    invoiced: false,
    assignmentCancelled: false,
    assignmentCancelledAt: null,
    partnerDeclinedAt: null,
    trainNumber: null,
    trainObservation: null,
    partnerUpdatePending: false,
    cancellationFee: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}
