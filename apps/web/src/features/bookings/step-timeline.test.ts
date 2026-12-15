import { describe, expect, it } from 'vitest'
import { stepTimes } from './step-timeline'

const at = (step: string, occurredAt: string, lat: number | null = null, lng: number | null = null) =>
  ({ id: step, tripId: 't1', step, occurredAt, lat, lng }) as never

describe('stepTimes', () => {
  it('lists every step in order, timing only those reached', () => {
    const rows = stepTimes({
      pickupAt: '2026-12-11T10:00:00.000Z',
      timezone: 'Europe/Paris',
      steps: [at('ACCEPTED', '2026-12-11T07:12:00.000Z'), at('TRANSMITTED', '2026-12-11T07:00:00.000Z')],
    })
    expect(rows.map((r) => r.label)).toEqual(['Sent', 'Received', 'Confirmed', 'OTW', 'IP', 'POB', 'Completed'])
    expect(rows.map((r) => r.local)).toEqual(['08:00', null, '08:12', null, null, null, null])
  })

  it('shows the trip’s local time, with Paris beside it when they differ', () => {
    const [sent] = stepTimes({
      pickupAt: '2026-12-11T15:00:00.000Z',
      timezone: 'Europe/London',
      steps: [at('TRANSMITTED', '2026-12-11T09:30:00.000Z')],
    })
    expect(sent.local).toBe('09:30')
    expect(sent.paris).toBe('10:30')
  })

  it('omits Paris when it is the same time, and adds the day when it is not the pickup day', () => {
    const [sent] = stepTimes({
      pickupAt: '2026-12-11T10:00:00.000Z',
      timezone: 'Europe/Paris',
      steps: [at('TRANSMITTED', '2026-12-10T17:45:00.000Z')],
    })
    expect(sent.local).toBe('10/12 18:45')
    expect(sent.paris).toBeNull()
  })

  it('links each driver step to where it was validated, and marks one without a position No GPS', () => {
    const rows = stepTimes({
      pickupAt: '2026-12-11T10:00:00.000Z',
      timezone: 'Europe/Paris',
      steps: [
        at('TRANSMITTED', '2026-12-11T07:00:00.000Z'),
        at('ACCEPTED', '2026-12-11T07:12:00.000Z', 43.6584, 7.2159),
        at('ENROUTE', '2026-12-11T08:40:00.000Z'),
      ],
    })
    // Sent is the dispatcher's: no GPS question there. Steps not reached: none either.
    expect(rows.map((r) => r.gps)).toEqual([null, null, 'https://www.google.com/maps?q=43.6584,7.2159', 'none', null, null, null])
  })
})

