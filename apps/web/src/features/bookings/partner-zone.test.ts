import { describe, expect, it } from 'vitest'
import { partnerCarFits, partnerServesBooking, type BookingEnd } from './partner-zone'

const zurich = { countryCode: 'CH', area: 'Zurich' }
const bls = { countryCode: 'CH', area: 'Bern' }
const nice = { countryCode: 'FR', area: 'Nice' }

const zurichAirport: BookingEnd = { countryCode: 'CH', text: 'Zurich Flughafen' }
const zurichCity: BookingEnd = { countryCode: 'CH', text: 'Bahnhofstrasse 1, Zürich' }
const niceEnd: BookingEnd = { countryCode: 'FR', text: 'Nice Côte d’Azur Airport' }

describe('partnerServesBooking', () => {
  it('offers a Zurich partner, not one from another Swiss city, for a Zurich airport → Zurich city transfer', () => {
    const ends = [zurichAirport, zurichCity]
    expect(partnerServesBooking(zurich, ends)).toBe(true)
    expect(partnerServesBooking(bls, ends)).toBe(false)
  })

  it('offers the partners of both ends for a Zurich → Nice transfer', () => {
    const ends = [zurichAirport, niceEnd]
    expect(partnerServesBooking(zurich, ends)).toBe(true)
    expect(partnerServesBooking(nice, ends)).toBe(true)
    expect(partnerServesBooking(bls, ends)).toBe(false)
  })

  it('does not offer a partner of the same city name in another country', () => {
    expect(partnerServesBooking({ countryCode: 'FR', area: 'Zurich' }, [zurichAirport])).toBe(false)
  })

  it('ignores accents and case in the zone', () => {
    expect(partnerServesBooking({ countryCode: 'CH', area: 'ZÜRICH' }, [zurichAirport])).toBe(true)
  })

  it('matches on the country alone when the partner has no zone', () => {
    expect(partnerServesBooking({ countryCode: 'FR', area: null }, [niceEnd])).toBe(true)
    expect(partnerServesBooking({ countryCode: 'FR', area: '' }, [{ countryCode: 'FR', text: 'Lyon' }])).toBe(true)
  })

  it('offers a "Local" partner for Nice, Cannes, Saint-Tropez and Monaco only', () => {
    const local = { countryCode: 'FR', area: 'Local' }
    expect(partnerServesBooking(local, [niceEnd])).toBe(true)
    expect(partnerServesBooking(local, [{ countryCode: 'FR', text: 'Cannes, Boulevard de la Croisette' }])).toBe(true)
    expect(partnerServesBooking(local, [{ countryCode: 'FR', text: 'Saint-Tropez' }])).toBe(true)
    expect(partnerServesBooking(local, [{ countryCode: 'MC', text: 'Monaco' }])).toBe(true)
    expect(partnerServesBooking(local, [{ countryCode: 'FR', text: 'Paris, Gare de Lyon' }])).toBe(false)
    expect(partnerServesBooking(local, [{ countryCode: 'FR', text: 'Gare de Venice' }])).toBe(false)
  })

  it('offers a "Local" partner for a transfer with one end on the Riviera', () => {
    const local = { countryCode: 'FR', area: 'Local' }
    const ends: BookingEnd[] = [{ countryCode: 'FR', text: 'Paris' }, { countryCode: 'FR', text: 'Nice Airport' }]
    expect(partnerServesBooking(local, ends)).toBe(true)
  })

  it('counts Monaco as France: a French Local partner serves a Monaco → Nice transfer', () => {
    const frenchLocal = { countryCode: 'FR', area: 'Local' }
    const ends: BookingEnd[] = [{ countryCode: 'MC', text: 'Monaco' }, { countryCode: 'MC', text: 'Nice' }]
    expect(partnerServesBooking(frenchLocal, ends)).toBe(true)
    expect(partnerServesBooking(zurich, ends)).toBe(false)
  })

  it('treats Nice, Cannes, Saint-Tropez and Monaco as one zone', () => {
    const cannes = { countryCode: 'FR', area: 'Cannes' }
    const tropez = { countryCode: 'FR', area: 'St Tropez' }
    const monaco = { countryCode: 'MC', area: 'Monaco' }
    const niceBooking: BookingEnd[] = [{ countryCode: 'FR', text: 'Nice Côte d’Azur Airport' }]
    expect(partnerServesBooking(cannes, niceBooking)).toBe(true)
    expect(partnerServesBooking(tropez, niceBooking)).toBe(true)
    expect(partnerServesBooking(monaco, niceBooking)).toBe(true)
    expect(partnerServesBooking(nice, [{ countryCode: 'FR', text: 'Port de Saint-Tropez' }])).toBe(true)
    expect(partnerServesBooking(nice, [{ countryCode: 'MC', text: 'Monaco, 16 Quai Jean-Charles Rey' }])).toBe(true)
  })

  it('keeps the Riviera apart from other French cities, and does not take Venice for Nice', () => {
    const paris = { countryCode: 'FR', area: 'Paris' }
    expect(partnerServesBooking(paris, [{ countryCode: 'FR', text: 'Nice Airport' }])).toBe(false)
    expect(partnerServesBooking(nice, [{ countryCode: 'FR', text: 'Gare de Venice' }])).toBe(false)
    expect(partnerServesBooking({ countryCode: 'FR', area: 'Cannes' }, [{ countryCode: 'FR', text: 'Lyon' }])).toBe(false)
  })

  it('does not offer a partner with no country on file', () => {
    expect(partnerServesBooking({ countryCode: null, area: 'Zurich' }, [zurichAirport])).toBe(false)
  })

  it('offers every partner while no end of the booking is located yet', () => {
    expect(partnerServesBooking(bls, [{ countryCode: '' }, {}])).toBe(true)
  })
})

describe('partnerCarFits', () => {
  const eBusiness = { fleetReserved: { categoryId: 'e-business' } }

  it('rules out a partner whose single car is of another category than the one asked for', () => {
    expect(partnerCarFits(eBusiness, 'van')).toBe(false)
    expect(partnerCarFits(eBusiness, 'e-business')).toBe(true)
  })

  it('keeps a driver with no reserved car, and any partner while no category is chosen', () => {
    expect(partnerCarFits({ fleetReserved: null }, 'van')).toBe(true)
    expect(partnerCarFits(eBusiness, undefined)).toBe(true)
  })
})
