import { describe, expect, it } from 'vitest'
import type { LiveMapEntryEntity } from '@cockpit/shared/api'
import { liveStatus } from './live-state'

const now = new Date('2026-12-15T10:00:00Z')
const minutesAgo = (m: number) => new Date(now.getTime() - m * 60_000).toISOString()
const entry = (over: Partial<LiveMapEntryEntity>): LiveMapEntryEntity => ({
  ref: 'R-CC1-26-1',
  driverName: 'Julien Petit',
  step: 'ENROUTE',
  pickupAt: '2026-12-15T10:30:00Z',
  timezone: 'Europe/Paris',
  pickupLocation: 'Nice Airport',
  mode: 'APP',
  state: 'OK',
  position: { lat: 43.6, lng: 7.2, at: minutesAgo(1) },
  ...over,
})

describe('liveStatus', () => {
  it('gives the age of the last position when all is well', () => {
    expect(liveStatus(entry({ position: { lat: 1, lng: 1, at: minutesAgo(0.2) } }), now)).toEqual({
      text: 'Position less than a minute ago',
      tone: 'ok',
    })
    expect(liveStatus(entry({ position: { lat: 1, lng: 1, at: minutesAgo(4) } }), now).text).toBe(
      'Position 4 min ago',
    )
  })

  it('warns in orange after 10 minutes without a position', () => {
    expect(liveStatus(entry({ state: 'STALE', position: { lat: 1, lng: 1, at: minutesAgo(12) } }), now)).toEqual({
      text: 'No position for 12 min · check with the driver',
      tone: 'warn',
    })
    expect(liveStatus(entry({ state: 'STALE', position: null }), now).text).toBe(
      'No position since the mission started · check with the driver',
    )
  })

  it('alerts in red when the phone has location turned off', () => {
    expect(liveStatus(entry({ state: 'OFF' }), now)).toEqual({
      text: 'Location turned off on the phone · call the driver',
      tone: 'alert',
    })
  })

  it('shows a partner chauffeur on the link in grey, hours included', () => {
    expect(
      liveStatus(entry({ mode: 'LINK', state: 'LINK', position: { lat: 1, lng: 1, at: minutesAgo(75) } }), now),
    ).toEqual({ text: 'Last position 1 h 15 min ago · tracking link', tone: 'muted' })
    expect(liveStatus(entry({ mode: 'LINK', state: 'LINK', position: null }), now).text).toBe(
      'No position yet · tracking link',
    )
  })
})
