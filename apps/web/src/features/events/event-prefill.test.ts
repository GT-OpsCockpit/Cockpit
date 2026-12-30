import { describe, expect, it } from 'vitest'
import { tripFormDefaults } from '../bookings/trip-form-schema'
import { forEventPlace } from './event-prefill'
import type { ConfirmedEvent } from './event-select-panel'

const meta = {
  countries: [
    { name: 'France', code: 'FR', tz: 'Europe/Paris', currency: 'EUR' },
    { name: 'Japan', code: 'JP', tz: 'Asia/Tokyo', currency: 'JPY' },
  ],
  vehicleTypes: [],
} as unknown as Parameters<typeof forEventPlace>[2]

const confirmed = {
  event: { ref: 'CC8-E001', client: { ref: 'CC8' } },
  place: { countryCode: 'JP', area: 'Tokyo', startDate: '2027-06-10T00:00:00.000Z', endDate: '2027-06-12T00:00:00.000Z' },
} as unknown as ConfirmedEvent

describe('forEventPlace', () => {
  it("brings the event's client, the place, its timezone and its first day", () => {
    expect(forEventPlace(tripFormDefaults(), confirmed, meta)).toMatchObject({
      clientRef: 'CC8',
      eventRef: 'CC8-E001',
      countryCode: 'JP',
      area: 'Tokyo',
      pickupTimezone: 'Asia/Tokyo',
      pickupDate: '2027-06-10',
    })
  })

  it("keeps a date already within the place's dates, its last day included, and no other", () => {
    const on = (pickupDate: string) => forEventPlace({ ...tripFormDefaults(), pickupDate }, confirmed, meta).pickupDate
    expect(on('2027-06-12')).toBe('2027-06-12')
    expect(on('2027-06-13')).toBe('2027-06-10')
  })

  it("does not carry a sticker over to the client's other event", () => {
    const draft = { ...tripFormDefaults(), clientRef: 'CC8', sticker: 'A12' }
    expect(forEventPlace({ ...draft, eventRef: 'CC8-E001' }, confirmed, meta).sticker).toBe('A12')
    expect(forEventPlace({ ...draft, eventRef: 'CC8-E002' }, confirmed, meta).sticker).toBe('')
  })

  it('leaves the draft to nobody without an event', () => {
    const draft = { ...tripFormDefaults(), clientRef: 'CC8', eventRef: 'CC8-E001' }
    expect(forEventPlace(draft, null, meta)).toMatchObject({ clientRef: '', eventRef: '' })
  })
})
