import { describe, expect, it } from 'vitest'
import {
  isOnMission,
  missionWindow,
  positionAlert,
  MISSION_LEAD_MS,
  POSITION_ALERT_MS,
} from './driver-tracking.js'

const H = 3_600_000
const MIN = 60_000
const now = new Date('2026-12-15T10:00:00Z')
const at = (ms: number) => new Date(now.getTime() + ms)
const trip = (steps: string[], pickupInMs: number, assignmentCancelled = false) => ({
  steps: steps.map((step) => ({ step })),
  pickupAt: at(pickupInMs),
  assignmentCancelled,
})

describe('missionWindow', () => {
  it('opens 2 hours before pickup and closes 12 hours after it', () => {
    const w = missionWindow(at(0))
    expect(w.from.getTime()).toBe(now.getTime() - 2 * H)
    expect(w.until.getTime()).toBe(now.getTime() + 12 * H)
    expect(MISSION_LEAD_MS).toBe(2 * H)
  })
})

describe('isOnMission', () => {
  it('needs the trip to be accepted', () => {
    expect(isOnMission(trip(['TRANSMITTED', 'RECEIVED'], H), now)).toBe(false)
    expect(isOnMission(trip(['TRANSMITTED', 'RECEIVED', 'ACCEPTED'], H), now)).toBe(true)
  })

  it('starts only 2 hours before pickup, even when accepted the evening before', () => {
    expect(isOnMission(trip(['ACCEPTED'], 2 * H + MIN), now)).toBe(false)
    expect(isOnMission(trip(['ACCEPTED'], 2 * H - MIN), now)).toBe(true)
  })

  it('stops at Job completed, on cancellation, and 12 hours after pickup at the latest', () => {
    expect(isOnMission(trip(['ACCEPTED', 'ENROUTE', 'DROPPED'], -H), now)).toBe(false)
    expect(isOnMission(trip(['ACCEPTED'], H, true), now)).toBe(false)
    expect(isOnMission(trip(['ACCEPTED', 'ONBOARD'], -11 * H), now)).toBe(true)
    expect(isOnMission(trip(['ACCEPTED', 'ONBOARD'], -13 * H), now)).toBe(false)
  })

  it('accepts the pickup as an ISO string, as the web receives it', () => {
    expect(
      isOnMission({ steps: [{ step: 'ACCEPTED' }], pickupAt: at(H).toISOString(), assignmentCancelled: false }, now),
    ).toBe(true)
  })
})

describe('positionAlert', () => {
  const missionStart = at(-30 * MIN)

  it('is OK while an app driver sent a position less than 10 minutes ago', () => {
    expect(positionAlert({ mode: 'APP', last: { at: at(-9 * MIN), locationOff: false }, missionStart }, now)).toBe('OK')
    expect(POSITION_ALERT_MS).toBe(10 * MIN)
  })

  it('is STALE after 10 minutes without a position, counted from the mission start when none came', () => {
    expect(positionAlert({ mode: 'APP', last: { at: at(-11 * MIN), locationOff: false }, missionStart }, now)).toBe('STALE')
    expect(positionAlert({ mode: 'APP', last: null, missionStart }, now)).toBe('STALE')
    expect(positionAlert({ mode: 'APP', last: null, missionStart: at(-5 * MIN) }, now)).toBe('OK')
  })

  it('is OFF when the phone reported location turned off', () => {
    expect(positionAlert({ mode: 'APP', last: { at: at(-MIN), locationOff: true }, missionStart }, now)).toBe('OFF')
  })

  it('never alerts for a chauffeur on the partner link', () => {
    expect(positionAlert({ mode: 'LINK', last: { at: at(-60 * MIN), locationOff: false }, missionStart }, now)).toBe('LINK')
    expect(positionAlert({ mode: 'LINK', last: null, missionStart }, now)).toBe('LINK')
  })
})
