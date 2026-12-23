import { describe, expect, it } from 'vitest'
import { TripEntityService, TripStepEntityStep, type TripEntity } from '@cockpit/shared/api'
import { flightCheckBlocker, routePriceChange, tripFormRules, type TripFormRulesInput } from './trip-form-rules'
import { baseTrip, step } from './test-fixtures'

const values = (overrides: Partial<TripFormRulesInput> = {}): TripFormRulesInput => ({
  service: TripEntityService.TSF,
  countryCode: 'FR',
  area: 'Nice',
  pickupLocation: '',
  dropoffLocation: '',
  pickupIata: '',
  dropoffIata: '',
  pickupDate: '',
  pickupTime: '',
  pickupTimezone: '',
  ...overrides,
})

describe('regNbrApplies', () => {
  it('is on for a local booking — our own fleet can serve it', () => {
    expect(tripFormRules(values({ area: 'Cannes' })).regNbrApplies).toBe(true)
    expect(tripFormRules(values({ area: 'Other', countryCode: 'MC' })).regNbrApplies).toBe(true)
  })

  it('is off for a farmed-out booking — there is no vehicle of ours to name', () => {
    expect(tripFormRules(values({ area: 'Berlin', countryCode: 'DE' })).regNbrApplies).toBe(false)
  })
})

describe('pocLocked', () => {
  it('is unlocked while creating a booking — there is no trip yet', () => {
    expect(tripFormRules(values()).pocLocked).toBe(false)
  })

  it('is unlocked until the driver is in position', () => {
    const trip = baseTrip({ steps: [step(TripStepEntityStep.ENROUTE)] })
    expect(tripFormRules(values(), trip).pocLocked).toBe(false)
  })

  it('locks once the driver is in position — the contact is already in use on the ground', () => {
    const trip = baseTrip({ steps: [step(TripStepEntityStep.ARRIVED)] })
    expect(tripFormRules(values(), trip).pocLocked).toBe(true)
  })
})

describe('parisHint', () => {
  it('restates the pickup time in Paris, and shows the day it lands on', () => {
    // 09:00 in New York on 2 Sept is 15:00 the same day in Paris.
    const rules = tripFormRules(
      values({ pickupTimezone: 'America/New_York', pickupDate: '2026-09-02', pickupTime: '09:00' }),
    )
    expect(rules.parisHint).toBe('Eq. 🕐 Paris : 15:00 (02/09)')
  })

  it('shows the day shift when the conversion crosses midnight', () => {
    // 23:00 in Tokyo on 2 Sept is 16:00 the same day in Paris; 02:00 is the day before.
    const rules = tripFormRules(
      values({ pickupTimezone: 'Asia/Tokyo', pickupDate: '2026-09-02', pickupTime: '02:00' }),
    )
    expect(rules.parisHint).toBe('Eq. 🕐 Paris : 19:00 (01/09)')
  })

  it('stays a bare label while the date/time/zone are not all known', () => {
    expect(tripFormRules(values()).parisHint).toBe('Eq. 🕐 Paris')
    expect(tripFormRules(values({ pickupTimezone: 'Europe/Paris', pickupDate: '2026-09-02' })).parisHint).toBe(
      'Eq. 🕐 Paris',
    )
  })

  it('stays a bare label rather than showing "Invalid DateTime" on a half-typed time', () => {
    const rules = tripFormRules(
      values({ pickupTimezone: 'Europe/Paris', pickupDate: '2026-09-02', pickupTime: '9' }),
    )
    expect(rules.parisHint).toBe('Eq. 🕐 Paris')
  })
})

describe('nameboardApplies', () => {
  it('is off for an ordinary address pickup', () => {
    expect(tripFormRules(values()).nameboardApplies).toBe(false)
  })

  it('is on for an airport pickup, by IATA code or by the live flag', () => {
    expect(tripFormRules(values({ pickupIata: 'NCE' })).nameboardApplies).toBe(true)
    expect(tripFormRules(values({ pickupIata: '', pickupIsAirport: true })).nameboardApplies).toBe(true)
  })

  it('is on for a train station pickup', () => {
    expect(tripFormRules(values({ pickupIsTrainStation: true })).nameboardApplies).toBe(true)
  })

  it('ignores a drop-off airport — only the pickup side is a meet-and-greet', () => {
    expect(tripFormRules(values({ dropoffIata: 'CDG' })).nameboardApplies).toBe(false)
  })
})

describe('dropoffRequired / showAirportInfo', () => {
  it('keeps the drop-off optional for an at-disposal booking — the car stays with the passenger', () => {
    expect(tripFormRules(values({ service: TripEntityService.ASD })).dropoffRequired).toBe(false)
    expect(tripFormRules(values({ service: TripEntityService.TSF })).dropoffRequired).toBe(true)
  })

  it('reveals the flight block as soon as either IATA code is known', () => {
    expect(tripFormRules(values()).showAirportInfo).toBe(false)
    expect(tripFormRules(values({ pickupIata: 'NCE' })).showAirportInfo).toBe(true)
    expect(tripFormRules(values({ dropoffIata: 'CDG' })).showAirportInfo).toBe(true)
  })

  // Geocoding recognises an airport more often than it can name one: JFK comes
  // back as an airport with no IATA in its tags. Keyed on the code alone, an
  // airport pickup then had nowhere to enter its flight number at all — the
  // legacy opened its Flight info popup on "is an airport" (common.js:1406).
  it('reveals it for an airport the geocoder could not name a code for', () => {
    expect(tripFormRules(values({ pickupIata: '', pickupIsAirport: true })).showAirportInfo).toBe(true)
    expect(tripFormRules(values({ dropoffIata: '', dropoffIsAirport: true })).showAirportInfo).toBe(true)
  })

  // `pickupIsAirport` is form-only: it comes off the live geocode and is gone
  // once the dialog is reopened on a saved booking, which then fell back on
  // the IATA code alone — the very case the test above covers. Its flight
  // number, buffer, FBO address, tail number and nameboard all went invisible
  // and uneditable. What the saved booking carries says it is an airport one.
  it('keeps it open on a saved booking that carries flight data but no code', () => {
    const carrying = (overrides: Partial<TripEntity>) =>
      tripFormRules(values(), baseTrip({ pickupIata: null, dropoffIata: null, ...overrides })).showAirportInfo
    expect(carrying({ flightNumber: 'AF1234' })).toBe(true)
    expect(carrying({ bufferTime: 45 })).toBe(true)
    expect(carrying({ fboAddress: 'Signature Flight Support Nice' })).toBe(true)
    expect(carrying({ tailNbr: 'FGHIJ' })).toBe(true)
    expect(carrying({ nameboard: 'Mr Smith' })).toBe(true)
  })

  it('stays shut on a saved booking with nothing of the sort in it', () => {
    expect(tripFormRules(values(), baseTrip()).showAirportInfo).toBe(false)
  })
})

// A flight number is only ever a commercial one; the handling agent (FBO) and
// tail number describe a private aircraft. The legacy locked the two out as
// soon as a flight number was typed rather than leaving them editable but
// meaningless (applyCommercialFlightLock, common.js:1658).
describe('commercialFlight / tailNbrIncomplete', () => {
  it('locks FBO and Tail out once a flight number is entered', () => {
    expect(tripFormRules(values()).commercialFlight).toBe(false)
    expect(tripFormRules(values({ flightNumber: '  ' })).commercialFlight).toBe(false)
    expect(tripFormRules(values({ flightNumber: 'AF1234' })).commercialFlight).toBe(true)
  })

  // Flagged, not refused — the legacy highlighted the field and left the
  // booking submittable (refreshTailHighlight, common.js:1649).
  it('flags a tail number that is not a whole one yet', () => {
    expect(tripFormRules(values({ tailNbr: '' })).tailNbrIncomplete).toBe(false)
    expect(tripFormRules(values({ tailNbr: 'FGH' })).tailNbrIncomplete).toBe(true)
    expect(tripFormRules(values({ tailNbr: 'FGHIJ' })).tailNbrIncomplete).toBe(false)
  })
})

// Clicking "Check" and getting nothing back is the one outcome that reads as a
// broken button. The legacy said what was missing instead ("Enter the PU
// date/time to verify the flight", common.js:1693).
describe('flightCheckBlocker', () => {
  it('lets the check run once the flight, date and time are all there', () => {
    expect(flightCheckBlocker({ flightNumber: 'AF7315', pickupDate: '2026-09-15', pickupTime: '14:30' })).toBeNull()
  })

  it('asks for a flight number before anything else', () => {
    expect(flightCheckBlocker({ flightNumber: '  ', pickupDate: '2026-09-15', pickupTime: '14:30' })).toBe(
      'Enter a flight number to check it.',
    )
  })

  it.each([
    ['no date', { pickupDate: '', pickupTime: '14:30' }],
    ['no time', { pickupDate: '2026-09-15', pickupTime: '' }],
    ['neither', { pickupDate: '', pickupTime: '' }],
  ])('says the pickup date/time is what it is missing — %s', (_case, when) => {
    expect(flightCheckBlocker({ flightNumber: 'AF7315', ...when })).toBe(
      'Enter the pickup date and time to verify the flight.',
    )
  })
})

describe('price hints', () => {
  it('totals an ASD hourly rate over the booked hours, for both rates', () => {
    const rules = tripFormRules(
      values({ service: TripEntityService.ASD, hours: 4, priceEur: 250, partnerRateEur: 180 }),
    )
    expect(rules.retailAsdTotal).toBe('Total net: 250.00 € × 4 h = 1000.00 €')
    expect(rules.partnerAsdTotal).toBe('Total net: 180.00 € × 4 h = 720.00 €')
  })

  it('shows no total for a non-ASD booking — the rate is already the price', () => {
    const rules = tripFormRules(
      values({ service: TripEntityService.TSF, hours: 4, priceEur: 250, partnerRateEur: 180 }),
    )
    expect(rules.retailAsdTotal).toBeUndefined()
    expect(rules.partnerAsdTotal).toBeUndefined()
  })

  it('shows the margin between the net amounts once both rates are in', () => {
    expect(tripFormRules(values({ priceEur: 200, priceExVat: true, partnerRateEur: 150 })).marginHint).toBe(
      '% Margin: 25.0 %',
    )
    // Retail entered incl. VAT: its VAT is stripped first.
    expect(tripFormRules(values({ priceEur: 200, priceExVat: false, partnerRateEur: 150 })).marginHint).toBe(
      '% Margin: 17.5 %',
    )
    // Partner rate quoted gross: its VAT is stripped too.
    expect(
      tripFormRules(values({ priceEur: 200, priceExVat: true, partnerRateEur: 165, partnerRateIncVat: true })).marginHint,
    ).toBe('% Margin: 25.0 %')
  })

  it('shows nothing rather than a misleading 0% while a rate is missing', () => {
    expect(tripFormRules(values({ priceEur: 200 })).marginHint).toBeUndefined()
    expect(tripFormRules(values({ partnerRateEur: 150 })).marginHint).toBeUndefined()
  })
})

// docs/feature-requests/booking-extras.md
describe('extras', () => {
  const line = { description: 'Waiting time', quantity: 2, unitPriceEur: 50, incVat: false, vatRate: 0.1 }
  const rates = { priceEur: 150, priceExVat: true, partnerRateEur: 100 }

  it('add the payouts to the partner’s total and both sides to the margin', () => {
    const rules = tripFormRules(values({ ...rates, extras: [{ ...line, payout: { ...line, unitPriceEur: 30 } }] }))
    expect(rules.partnerPayoutTotal).toBe('Partner total: 160.00 € net, incl. 1 payout')
    expect(rules.marginHint).toBe('% Margin: 36.0 %')
  })

  it('show no partner total without a payout', () => {
    expect(tripFormRules(values({ ...rates, extras: [line] })).partnerPayoutTotal).toBeUndefined()
  })
})

describe('routePriceChange', () => {
  const change = (overrides: Partial<Parameters<typeof routePriceChange>[0]>) =>
    routePriceChange({
      price: undefined,
      proposed: undefined,
      lastProposed: undefined,
      routeChanged: false,
      placeChanged: false,
      ...overrides,
    })

  it('gives a new route its rate, or clears the price', () => {
    expect(change({ routeChanged: true, price: 150, proposed: 90 })).toBe('propose')
    expect(change({ routeChanged: true, price: 150 })).toBe('clear')
  })

  it('leaves a typed price alone when the address lookup answers', () => {
    expect(change({ placeChanged: true, price: 150 })).toBe('keep')
    expect(change({ placeChanged: true, price: 150, proposed: 90 })).toBe('keep')
    expect(change({ placeChanged: true, price: 150, proposed: 90, lastProposed: 80 })).toBe('keep')
  })

  it('lets the lookup propose a rate, correct the one proposed or withdraw it', () => {
    expect(change({ placeChanged: true, proposed: 90 })).toBe('propose')
    expect(change({ placeChanged: true, price: 80, lastProposed: 80, proposed: 90 })).toBe('propose')
    expect(change({ placeChanged: true, price: 80, lastProposed: 80 })).toBe('clear')
  })

  it('only fills an empty price when rates finish loading', () => {
    expect(change({ proposed: 90 })).toBe('propose')
    expect(change({ price: 80, lastProposed: 80, proposed: 90 })).toBe('keep')
  })
})
