import { describe, expect, it } from 'vitest'
import { cancellationFeeLabel, clientAccountLabel, dayBreakLabel, fleetVehicleLabel, itineraryLabel, pocTooltipLabel, shortPlaceLabel, urgencyRowClass } from './trip-display'
import { baseClient, baseEvent, baseTrip, step } from './test-fixtures'
import { TripEntityCancellationFee, TripEntityService, TripStepEntityStep } from '@cockpit/shared/api'
import type { TripEntity } from '@cockpit/shared/api'

// A full street address doesn't fit the Itinerary column next to Reg Nbr,
// Sub-C and Driver — and cutting it at the first comma keeps the wrong end.
// Ported from shortPlaceLabel (common.js:2032).
describe('shortPlaceLabel', () => {
  it('leads with the city and keeps the rest behind it', () => {
    expect(shortPlaceLabel('Hotel Negresco, Nice, France', null, 'Europe/Paris')).toBe('Nice, Hotel Negresco')
  })

  it('names the Paris arrondissement a postal code gives away', () => {
    expect(shortPlaceLabel('12 rue de Tolbiac, 75013 Paris', null, 'Europe/Paris')).toBe('Paris 13, 12 rue de Tolbiac')
  })

  it("leads with the trip's own city when the address names it, and strips it from the rest", () => {
    expect(shortPlaceLabel('Gare de Lyon, Paris', null, 'Europe/Paris')).toBe('Paris, Gare de Lyon')
  })

  // "place, city, country" is the shape the address search returns, so the
  // city is the second-to-last segment rather than the last.
  it('takes the city segment of a comma-separated address', () => {
    expect(shortPlaceLabel('Hotel Martinez, Cannes, France', null, 'Europe/Paris')).toBe('Cannes, Hotel Martinez')
  })

  it('keeps a one-segment address as it is: the time zone does not say the city', () => {
    expect(shortPlaceLabel('Hotel Negresco', null, 'Europe/Paris')).toBe('Hotel Negresco')
    expect(shortPlaceLabel('Somewhere unlisted', null, null)).toBe('Somewhere unlisted')
  })

  it("keeps an airport code behind the airport's own city, not its time zone's", () => {
    expect(shortPlaceLabel('Charles de Gaulle Airport', 'CDG', 'Europe/Paris')).toBe('Paris, CDG')
    expect(shortPlaceLabel('Nice Airport', 'NCE', 'Europe/Paris')).toBe('Nice, NCE')
    expect(shortPlaceLabel('Aéroport de Biarritz', 'BIQ', 'Europe/Paris')).toBe('Biarritz, BIQ')
    expect(shortPlaceLabel('Somewhere', 'JFK', null)).toBe('New York, JFK')
  })

  it('shows the code of an airport that is not in the list with the city of its address, or alone', () => {
    expect(shortPlaceLabel('Aéroport, 56270 Ploemeur, France', 'LRT', 'Europe/Paris')).toBe('Ploemeur, LRT')
    expect(shortPlaceLabel('Aéroport de Lorient, France', 'LRT', 'Europe/Paris')).toBe('LRT')
  })

  it('falls back to an em dash rather than an empty cell', () => {
    expect(shortPlaceLabel('', null, 'Europe/Paris')).toBe('—')
    expect(shortPlaceLabel(null, null, null)).toBe('—')
  })

  it('reads a timezone city with an underscore as the name it stands for', () => {
    expect(shortPlaceLabel('JFK Terminal 4, New York', null, 'America/New_York')).toBe('New York, JFK Terminal 4')
  })
})

describe('itineraryLabel', () => {
  it('shortens both ends', () => {
    const trip = baseTrip({
      pickupLocation: 'Hotel Negresco, Nice, France',
      dropoffLocation: 'Aéroport, Cannes, France',
      timezone: 'Europe/Paris',
    })
    expect(itineraryLabel(trip)).toBe('Nice, Hotel Negresco → Cannes, Aéroport')
  })

  it('says how long an at-disposal booking runs instead of a drop-off', () => {
    const trip = baseTrip({ service: TripEntityService.ASD, hours: 4, pickupLocation: 'Nice, France' })
    expect(itineraryLabel(trip)).toEqual(expect.stringContaining('→ ASD (4h)'))
  })
})

// The Bookings table printed the Prisma enum member straight out ("Fee: FIFTY")
// where the legacy — and v2's own cancel dialog — say "Fee: 50%"
// (common.js:3114 / booking-cancel-dialog.tsx's FEE_OPTIONS).
describe('cancellationFeeLabel', () => {
  it.each([
    [TripEntityCancellationFee.FREE, 'Free'],
    [TripEntityCancellationFee.FIFTY, '50%'],
    [TripEntityCancellationFee.SEVENTYFIVE, '75%'],
    [TripEntityCancellationFee.HUNDRED, '100%'],
  ])('reads %s as %s', (fee, expected) => {
    expect(cancellationFeeLabel(fee)).toBe(expected)
  })

  it('has nothing to say about a booking that was never cancelled', () => {
    expect(cancellationFeeLabel(null)).toBeNull()
  })
})

// The Reg Nbr column showed the vehicle's acronym and a dash when it had none,
// which reads exactly like "no vehicle assigned" — seen live on AA-001-BC,
// assigned and yet shown as "—". The legacy did the same and lived with it
// (common.js:2604-2611); here the plate is the honest fallback.
describe('fleetVehicleLabel', () => {
  it('prefers the acronym, which is what the column is sized for', () => {
    expect(fleetVehicleLabel(baseTrip({ fleetVehicle: { regNbr: 'AA-001-BC', acronym: 'MERC1' } as never }))).toBe(
      'MERC1',
    )
  })

  it('falls back to the plate rather than claim there is no vehicle', () => {
    expect(fleetVehicleLabel(baseTrip({ fleetVehicle: { regNbr: 'AA-001-BC', acronym: null } as never }))).toBe(
      'AA-001-BC',
    )
  })

  it('still says "—" when no vehicle is assigned at all', () => {
    expect(fleetVehicleLabel(baseTrip({ fleetVehicle: null }))).toBe('—')
  })
})

// The person to call when a pickup goes wrong is often not the passenger — a
// PA, an event coordinator. The legacy surfaced them on hover over the
// passenger line, and only when they differ (common.js:3108): on a list where
// most bookings have the passenger as their own contact, showing it every time
// is noise nobody reads.
describe('pocTooltipLabel', () => {
  it('names the POC and the number to reach them on', () => {
    expect(
      pocTooltipLabel(baseTrip({ passengerName: 'Jane Doe', pocName: 'Claire Bonnet', pocPhone: '+33611223344' })),
    ).toBe('POC: Claire Bonnet · +33 6 11 22 33 44')
  })

  it('names the POC alone when no number is on file', () => {
    expect(pocTooltipLabel(baseTrip({ passengerName: 'Jane Doe', pocName: 'Claire Bonnet', pocPhone: null }))).toBe(
      'POC: Claire Bonnet',
    )
  })

  it('says nothing when the POC is the passenger', () => {
    expect(pocTooltipLabel(baseTrip({ passengerName: 'Jane Doe', pocName: 'Jane Doe' }))).toBeNull()
  })

  it('says nothing when no POC is named', () => {
    expect(pocTooltipLabel(baseTrip({ passengerName: 'Jane Doe', pocName: null }))).toBeNull()
  })
})

// docs/feature-requests/upcoming-day-separators.md
describe('dayBreakLabel', () => {
  const at = (pickupAt: string) => baseTrip({ pickupAt })

  it('names the new day when the next trip falls on another Paris day', () => {
    expect(dayBreakLabel(at('2026-12-17T19:40:00.000Z'), at('2026-12-18T08:00:00.000Z'))).toBe('Friday 18 December')
  })

  it('is null between two trips of the same Paris day', () => {
    expect(dayBreakLabel(at('2026-12-17T08:00:00.000Z'), at('2026-12-17T19:40:00.000Z'))).toBeNull()
  })

  it('cuts days at midnight in Paris, not UTC', () => {
    // 23:01 and 23:30 UTC on the 17th are both already the 18th in Paris (UTC+1).
    expect(dayBreakLabel(at('2026-12-17T23:01:00.000Z'), at('2026-12-17T23:30:00.000Z'))).toBeNull()
    expect(dayBreakLabel(at('2026-12-17T22:59:00.000Z'), at('2026-12-17T23:01:00.000Z'))).toBe('Friday 18 December')
  })

  it('is null before the first trip: the line sits between two days', () => {
    expect(dayBreakLabel(undefined, at('2026-12-18T08:00:00.000Z'))).toBeNull()
  })
})

describe('urgencyRowClass', () => {
  const soon = (reached: TripStepEntityStep | null, over: Partial<TripEntity> = {}) =>
    urgencyRowClass(
      baseTrip({
        pickupAt: new Date(Date.now() + 30 * 60_000).toISOString(),
        driverId: 'driver-1',
        steps: reached ? [step(reached)] : [],
        ...over,
      }),
    )

  it('warns under an hour from the pickup until the driver has confirmed', () => {
    expect(soon(null, { driverId: null })).toBe('bg-destructive/15')
    expect(soon(null)).toBe('bg-destructive/15')
    expect(soon(TripStepEntityStep.RECEIVED)).toBe('bg-destructive/15')
  })

  it('stops as soon as the assigned driver or partner has confirmed, up to Completed', () => {
    expect(soon(TripStepEntityStep.ACCEPTED)).toBe('')
    expect(soon(TripStepEntityStep.DROPPED)).toBe('')
    expect(soon(TripStepEntityStep.ACCEPTED, { driverId: null, subContractor: true, directPartnerId: 'p-1' })).toBe('')
  })

  it('still warns when nobody is assigned any more, or the partner declined', () => {
    expect(soon(TripStepEntityStep.ACCEPTED, { driverId: null })).toBe('bg-destructive/15')
    expect(
      soon(TripStepEntityStep.ACCEPTED, { driverId: null, subContractor: true, directPartnerId: 'p-1', partnerDeclinedAt: '2026-01-01T00:00:00.000Z' }),
    ).toBe('bg-destructive/15')
  })
})

describe('clientAccountLabel', () => {
  it("clarifies an event's booking with the event, an ordinary one with the client's name", () => {
    const client = baseClient({ acronym: 'ACM', company: 'Acme Corp' })
    expect(clientAccountLabel(baseTrip({ client }))).toEqual({ primary: 'ACM', secondary: 'Acme Corp' })
    expect(clientAccountLabel(baseTrip({ client, event: baseEvent({ name: 'Gala' }) }))).toEqual({ primary: 'ACM', secondary: 'Gala' })
    const noAcronym = baseClient({ acronym: null, company: 'Acme Corp' })
    expect(clientAccountLabel(baseTrip({ client: noAcronym }))).toEqual({ primary: 'Acme Corp' })
  })
})
