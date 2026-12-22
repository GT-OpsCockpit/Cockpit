import { describe, expect, it } from 'vitest'
import { TripEntityBilling, TripEntityService } from '@cockpit/shared/api'
import { tripFormSchema, type TripFormValues } from './trip-form-schema'

function validBase(overrides: Partial<TripFormValues> = {}): TripFormValues {
  return {
    countryCode: 'FR',
    area: 'Local',
    pickupDate: '2026-09-01',
    pickupTime: '10:00',
    service: TripEntityService.TSF,
    hours: undefined,
    vehicleType: 'business',
    paxCount: 1,
    clientRef: 'CI1',
    billing: TripEntityBilling.ACCOUNT,
    passengerName: 'Jane Doe',
    pickupLocation: 'Nice Airport',
    dropoffLocation: 'Hotel Negresco',
    instructions: '',
    pocName: '',
    pocPhone: '',
    driverRef: '',
    fleetRegNbr: '',
    extras: [],
    subContractor: false,
    partnerRef: '',
    priceEur: 150,
    partnerRateEur: undefined,
    tracking: true,
    emailConfirmation: false,
    flightNumber: '',
    bufferTime: undefined,
    fboAddress: '',
    tailNbr: '',
    pickupIata: '',
    dropoffIata: '',
    pickupTimezone: '',
    notifyDriver: false,
    ...overrides,
  }
}

function issuePaths(values: TripFormValues): string[] {
  const result = tripFormSchema.safeParse(values)
  return result.success ? [] : result.error.issues.map((i) => String(i.path[0]))
}

describe('tripFormSchema — conditional validation', () => {
  it('accepts a fully valid TSF booking', () => {
    expect(tripFormSchema.safeParse(validBase()).success).toBe(true)
  })

  describe('airport pickup — flight details are required', () => {
    it('rejects an airport pickup with no flight details at all', () => {
      expect(issuePaths(validBase({ pickupIsAirport: true }))).toContain('flightNumber')
    })

    it('accepts a commercial flight number alone', () => {
      expect(tripFormSchema.safeParse(validBase({ pickupIsAirport: true, flightNumber: 'AF1234', nameboard: 'Jane Doe' })).success).toBe(true)
    })

    it('needs both the tail number and the FBO address for a private flight', () => {
      expect(issuePaths(validBase({ pickupIsAirport: true, tailNbr: 'N123AB' }))).toEqual(['fboAddress'])
      expect(issuePaths(validBase({ pickupIsAirport: true, fboAddress: 'Signature, Le Bourget' }))).toEqual(['flightNumber', 'nameboard'])
      expect(
        tripFormSchema.safeParse(
          validBase({ pickupIsAirport: true, tailNbr: 'N123AB', fboAddress: 'Signature, Le Bourget' }),
        ).success,
      ).toBe(true)
    })

    it('asks for nothing when the pickup is not an airport', () => {
      expect(tripFormSchema.safeParse(validBase({ pickupIsAirport: false })).success).toBe(true)
    })
  })

  describe('nameboard — required for an airport or train station pickup, not for a private jet', () => {
    it('is required for a commercial airport pickup', () => {
      expect(issuePaths(validBase({ pickupIsAirport: true, flightNumber: 'AF1234', nameboard: '' }))).toEqual(['nameboard'])
      expect(issuePaths(validBase({ pickupIsAirport: true, flightNumber: 'AF1234', nameboard: '  ' }))).toEqual(['nameboard'])
    })

    it('is required for a train station pickup', () => {
      expect(issuePaths(validBase({ pickupIsTrainStation: true, nameboard: '' }))).toEqual(['nameboard'])
      expect(tripFormSchema.safeParse(validBase({ pickupIsTrainStation: true, nameboard: 'Jane Doe' })).success).toBe(true)
    })

    it('is not required for a private jet', () => {
      expect(
        tripFormSchema.safeParse(
          validBase({ pickupIsAirport: true, tailNbr: 'N123AB', fboAddress: 'Signature, Le Bourget', nameboard: '' }),
        ).success,
      ).toBe(true)
    })

    it('is not asked for a drop-off at an airport or station', () => {
      expect(tripFormSchema.safeParse(validBase({ dropoffIsAirport: true, dropoffIata: 'NCE', nameboard: '' })).success).toBe(true)
    })
  })

  describe('payment — no longer asked in a booking', () => {
    it('accepts a booking with no payment: the customer\'s is used', () => {
      expect(tripFormSchema.safeParse(validBase({ billing: undefined })).success).toBe(true)
    })
  })

  describe('drop-off location — required except for ASD', () => {
    it('rejects a TSF booking with no drop-off', () => {
      expect(issuePaths(validBase({ dropoffLocation: '' }))).toContain('dropoffLocation')
    })

    it('rejects a SPEC booking with no drop-off', () => {
      expect(
        issuePaths(validBase({ service: TripEntityService.SPEC, dropoffLocation: '', instructions: 'Meet at gate 4' })),
      ).toContain('dropoffLocation')
    })

    it('accepts an ASD booking with no drop-off', () => {
      const result = tripFormSchema.safeParse(
        validBase({ service: TripEntityService.ASD, dropoffLocation: '', hours: 4 }),
      )
      expect(result.success).toBe(true)
    })
  })

  describe('hours — required for ASD, between 2 and 48', () => {
    it('rejects ASD with hours unset', () => {
      expect(issuePaths(validBase({ service: TripEntityService.ASD, hours: undefined, dropoffLocation: '' }))).toContain(
        'hours',
      )
    })

    it.each([0, 1, 49, 100])('rejects ASD with out-of-range hours (%i)', (hours) => {
      expect(issuePaths(validBase({ service: TripEntityService.ASD, hours, dropoffLocation: '' }))).toContain('hours')
    })

    it.each([2, 48])('accepts ASD at the boundary (%i hours)', (hours) => {
      const result = tripFormSchema.safeParse(validBase({ service: TripEntityService.ASD, hours, dropoffLocation: '' }))
      expect(result.success).toBe(true)
    })

    it('is not enforced for a non-ASD service, even left unset', () => {
      const result = tripFormSchema.safeParse(validBase({ service: TripEntityService.TSF, hours: undefined }))
      expect(result.success).toBe(true)
    })
  })

  describe('instructions — required for SPEC', () => {
    it('rejects SPEC with no instructions', () => {
      expect(issuePaths(validBase({ service: TripEntityService.SPEC, instructions: '' }))).toContain('instructions')
    })

    it('rejects SPEC with whitespace-only instructions', () => {
      expect(issuePaths(validBase({ service: TripEntityService.SPEC, instructions: '   ' }))).toContain('instructions')
    })

    it('accepts SPEC once instructions are provided', () => {
      const result = tripFormSchema.safeParse(validBase({ service: TripEntityService.SPEC, instructions: 'Meet at gate 4' }))
      expect(result.success).toBe(true)
    })

    it('is not enforced for TSF or ASD', () => {
      const tsf = tripFormSchema.safeParse(validBase({ service: TripEntityService.TSF, instructions: '' }))
      const asd = tripFormSchema.safeParse(validBase({ service: TripEntityService.ASD, instructions: '', dropoffLocation: '', hours: 4 }))
      expect(tsf.success).toBe(true)
      expect(asd.success).toBe(true)
    })
  })

  // Unlike the legacy's sub-contract popup, which refused to confirm without
  // one (common.js:2812), this form lets a job be farmed out with no price
  // agreed yet — both Retail price and Partner rate net can be filled in once
  // they're known.
  describe('partnerRateEur — optional even when sub-contracting', () => {
    it('accepts a sub-contracted booking with no partner rate', () => {
      expect(
        tripFormSchema.safeParse(
          validBase({ subContractor: true, partnerRateEur: undefined, partnerRef: 'D-XX-XX-UBE-001' }),
        ).success,
      ).toBe(true)
    })

    it('still rejects a negative partner rate', () => {
      expect(
        issuePaths(validBase({ subContractor: true, partnerRateEur: -10, partnerRef: 'D-XX-XX-UBE-001' })),
      ).toContain('partnerRateEur')
    })

    it('accepts a sub-contracted booking once a rate is given', () => {
      expect(
        tripFormSchema.safeParse(validBase({ subContractor: true, partnerRateEur: 90, partnerRef: 'D-XX-XX-UBE-001' }))
          .success,
      ).toBe(true)
    })

    it('asks nothing of a booking that is not sub-contracted', () => {
      expect(tripFormSchema.safeParse(validBase({ subContractor: false, partnerRateEur: undefined })).success).toBe(true)
    })
  })

  // The legacy kept the submit button greyed out until the Partner company was
  // entered (refreshFormGuards, common.js:1046-1054). Without it a booking is
  // farmed out to nobody: the server pins it at "Sent" and never re-arms the
  // Send button (decideAssignment's `locked`), so it silently goes nowhere.
  describe('partnerRef — required to sub-contract', () => {
    it('rejects a sub-contracted booking with no partner company', () => {
      expect(issuePaths(validBase({ subContractor: true, partnerRateEur: 90, partnerRef: '' }))).toContain('partnerRef')
    })

    it('rejects a partner company that is only whitespace', () => {
      expect(issuePaths(validBase({ subContractor: true, partnerRateEur: 90, partnerRef: '   ' }))).toContain(
        'partnerRef',
      )
    })

    it('asks nothing of a booking that is not sub-contracted', () => {
      expect(tripFormSchema.safeParse(validBase({ subContractor: false, partnerRef: '' })).success).toBe(true)
    })
  })

  // Every message here is rendered verbatim to the dispatcher by <FormMessage>.
  // Zod's own defaults ("Too small: expected string to have >=1 characters")
  // are internal wording that leaked to the screen on Area and Pax nb — this
  // block pins the readable text and guards the whole schema against the next
  // constraint added without one.
  describe('error messages — readable, never Zod internals', () => {
    function messagesFor(values: TripFormValues): string[] {
      const result = tripFormSchema.safeParse(values)
      return result.success ? [] : result.error.issues.map((i) => i.message)
    }

    it('names the Area field rather than its string length', () => {
      expect(messagesFor(validBase({ area: '' }))).toContain('Area is required.')
    })

    it.each([0, 51])('states the Pax nb range rather than the bound (%i)', (paxCount) => {
      expect(messagesFor(validBase({ paxCount }))).toContain('Pax nb must be between 1 and 50.')
    })

    it('states the Pax nb range for a fractional count', () => {
      expect(messagesFor(validBase({ paxCount: 2.5 }))).toContain('Pax nb must be between 1 and 50.')
    })

    it('rejects a negative price in words', () => {
      expect(messagesFor(validBase({ priceEur: -5 }))).toContain('A price cannot be negative.')
    })

    it('rejects a negative buffer time in words', () => {
      expect(messagesFor(validBase({ bufferTime: -10 }))).toContain('Buffer time cannot be negative.')
    })

    it('leaves no Zod default message anywhere, however many fields are wrong', () => {
      const messages = messagesFor(
        validBase({
          area: '',
          paxCount: 0,
          countryCode: '',
          passengerName: '',
          pickupLocation: '',
          priceEur: -1,
          bufferTime: -1,
        }),
      )
      expect(messages.length).toBeGreaterThan(0)
      for (const message of messages) {
        expect(message).not.toMatch(/^(Too small|Too big|Invalid input|Invalid option)/)
      }
    })
  })
})

describe('tripFormSchema — the client price', () => {
  it('is required: a booking without a retail price cannot be saved', () => {
    const result = tripFormSchema.safeParse(validBase({ priceEur: undefined }))
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.issues.map((i) => i.path[0])).toContain('priceEur')
    }
  })

  it('accepts a typed price', () => {
    expect(tripFormSchema.safeParse(validBase({ priceEur: 90 })).success).toBe(true)
  })
})

describe('tripFormSchema — a VIP M&G service', () => {
  const issuePathsOf = (values: TripFormValues) => {
    const result = tripFormSchema.safeParse(values)
    return result.success ? [] : result.error.issues.map((i) => String(i.path[0]))
  }
  // A drop-off in town: no airport on the drop-off side.
  const vip = (overrides: Partial<TripFormValues> = {}) =>
    validBase({
      pickupIsAirport: true,
      pickupIata: 'CDG',
      flightNumber: 'AF1234',
      nameboard: 'Jane Doe',
      vipProviderId: 'vip-1',
      luggageCount: 3,
      ...overrides,
    })

  it('needs the number of bags once a provider is chosen', () => {
    expect(issuePathsOf(vip({ luggageCount: undefined }))).toEqual(['luggageCount'])
    expect(issuePathsOf(vip({ luggageCount: 0 }))).toEqual([])
    expect(issuePathsOf(vip())).toEqual([])
  })

  it('asks nothing about bags when there is no VIP service', () => {
    expect(issuePathsOf(vip({ vipProviderId: '', luggageCount: undefined }))).toEqual([])
  })

  it('needs the departure flight when the service ends at an airport', () => {
    const departure = {
      pickupIsAirport: false,
      pickupIata: '',
      dropoffIsAirport: true,
      dropoffIata: 'CDG',
      nameboard: '',
    }
    expect(issuePathsOf(vip({ ...departure, flightNumber: '' }))).toContain('flightNumber')
    expect(issuePathsOf(vip({ ...departure, flightNumber: 'AF1234' }))).toEqual([])
  })
})

// docs/feature-requests/booking-extras.md
describe('extras', () => {
  const line = { description: 'Waiting time', quantity: 1, unitPriceEur: 40, incVat: false, vatRate: 0.1, done: true }

  it('refuses to save while a line awaits its ✓, and accepts it validated', () => {
    const open = tripFormSchema.safeParse(validBase({ extras: [{ ...line, done: false, payout: null }] }))
    expect(open.error?.issues.map((i) => i.path[0])).toEqual(['extras'])
    expect(tripFormSchema.safeParse(validBase({ extras: [{ ...line, payout: null }] })).success).toBe(true)
  })
})
