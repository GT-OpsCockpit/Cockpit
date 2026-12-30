import { describe, expect, it } from 'vitest'
import { eventDates, eventStatus } from './client-events.js'

const event = {
  validatedAt: null,
  places: [
    { startDate: '2027-06-04T00:00:00.000Z', endDate: '2027-06-06T00:00:00.000Z' },
    { startDate: '2027-06-01T00:00:00.000Z', endDate: '2027-06-03T00:00:00.000Z' },
  ],
}

describe('an event over several places', () => {
  it('lasts from its first day to its last, whatever their order', () => {
    expect(eventDates(event)).toEqual({ start: '2027-06-01', end: '2027-06-06' })
  })

  it.each([
    ['2027-05-31', 'UPCOMING'],
    ['2027-06-01', 'ONGOING'],
    ['2027-06-06', 'ONGOING'],
    ['2027-06-07', 'TO_VALIDATE'],
  ])('on %s is %s', (today, status) => {
    expect(eventStatus(event, today)).toBe(status)
  })

  it('stays validated once its overview is', () => {
    expect(eventStatus({ ...event, validatedAt: '2027-06-08T10:00:00.000Z' }, '2027-06-09')).toBe('VALIDATED')
  })
})
