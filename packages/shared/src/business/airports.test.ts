import { describe, expect, it } from 'vitest'
import { AIRPORT_CODES, airportForCode, airportNear } from './airports.js'

describe('AIRPORT_CODES', () => {
  it('lists each three-letter code once, with a city and a search', () => {
    expect(new Set(AIRPORT_CODES.map((a) => a.iata)).size).toBe(AIRPORT_CODES.length)
    for (const a of AIRPORT_CODES) {
      expect(a.iata).toMatch(/^[A-Z]{3}$/)
      expect(a.city).not.toBe('')
      expect(a.query).not.toBe('')
    }
  })
})

describe('airportForCode', () => {
  it('finds an airport by its code, however it is typed', () => {
    expect(airportForCode(' nce ')?.city).toBe('Nice')
    expect(airportForCode('LBG')?.city).toBe('Paris')
  })

  it('finds nothing for anything else', () => {
    expect(airportForCode('Nice')).toBeUndefined()
    expect(airportForCode('ZZZ')).toBeUndefined()
    expect(airportForCode(null)).toBeUndefined()
  })
})

describe('airportNear', () => {
  it('finds the airport a terminal or an FBO stands in', () => {
    // Nice T2, then the CDG T2E position Google gives.
    expect(airportNear(43.6602, 7.2052)?.iata).toBe('NCE')
    expect(airportNear(49.0040, 2.5768)?.iata).toBe('CDG')
    expect(airportNear(48.9614, 2.4372)?.iata).toBe('LBG')
  })

  it('finds nothing away from a listed airport', () => {
    expect(airportNear(43.775, 7.5)).toBeUndefined()
    expect(airportNear(48.8566, 2.3522)).toBeUndefined()
  })

  it('keeps two listed airports apart', () => {
    for (const a of AIRPORT_CODES) expect(airportNear(a.lat, a.lon)?.iata).toBe(a.iata)
  })
})
