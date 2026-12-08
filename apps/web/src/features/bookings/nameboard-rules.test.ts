import { describe, expect, it } from 'vitest'
import { isPrivateFlight, nameboardApplies, nameboardRequired } from './nameboard-rules'

describe('nameboard rules', () => {
  it('applies to an airport or train station PICKUP only', () => {
    expect(nameboardApplies({ pickupIata: 'NCE' })).toBe(true)
    expect(nameboardApplies({ pickupIsAirport: true })).toBe(true)
    expect(nameboardApplies({ pickupIsTrainStation: true })).toBe(true)
    expect(nameboardApplies({})).toBe(false)
  })

  it('is required for a commercial airport pickup and a train station pickup', () => {
    expect(nameboardRequired({ pickupIsAirport: true, flightNumber: 'AF1234' })).toBe(true)
    expect(nameboardRequired({ pickupIsTrainStation: true })).toBe(true)
  })

  it('is not required for a private jet, or when the pickup is neither', () => {
    expect(nameboardRequired({ pickupIsAirport: true, tailNbr: 'N123AB' })).toBe(false)
    expect(isPrivateFlight({ pickupIsAirport: true, tailNbr: 'N123AB' })).toBe(true)
    expect(isPrivateFlight({ pickupIsAirport: true, flightNumber: 'AF1234', tailNbr: 'N123AB' })).toBe(false)
    expect(nameboardRequired({})).toBe(false)
  })
})
