import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { LiveClock } from './live-clock'

// A UTC instant, so Paris time is the same on every machine (no TZ is pinned
// for the suite, see vite.config.ts): 12:32:07Z is 14:32 CEST in Paris.
// Intl is left out of the fakes: the fake one would hide `browserZone`'s spy.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] })
  vi.setSystemTime(new Date('2026-08-28T12:32:07Z'))
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

/** Makes the browser report `timeZone` as its own zone. */
function browserZone(timeZone: string) {
  const real = Intl.DateTimeFormat.prototype.resolvedOptions
  vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockImplementation(function (
    this: Intl.DateTimeFormat,
  ) {
    return { ...real.call(this), timeZone }
  })
}

const lines = () => screen.getAllByTestId('clock-line').map((line) => line.textContent)

describe('LiveClock', () => {
  it('shows the date and Paris time with its zone label', () => {
    render(<LiveClock />)
    expect(lines().at(-1)).toBe('Fri 28 Aug 2026 · 14:32 CEST · Paris')
  })

  it('moves to the next minute as time passes', () => {
    render(<LiveClock />)
    act(() => void vi.advanceTimersByTime(53_000))
    expect(lines().at(-1)).toBe('Fri 28 Aug 2026 · 14:33 CEST · Paris')
  })

  it('shows Paris only, on one line, when the browser is in Paris', () => {
    browserZone('Europe/Paris')
    render(<LiveClock />)
    expect(lines()).toEqual(['Fri 28 Aug 2026 · 14:32 CEST · Paris'])
  })

  it('adds the browser’s own city above Paris when its zone differs', () => {
    browserZone('America/New_York')
    render(<LiveClock />)
    expect(lines()).toHaveLength(2)
    expect(lines()[0]).toMatch(/^Fri 28 Aug 2026 · 08:32 .* · New York$/)
    expect(lines()[1]).toBe('Fri 28 Aug 2026 · 14:32 CEST · Paris')
  })

  it('clears its interval on unmount, so no timer outlives the component', () => {
    const { unmount } = render(<LiveClock />)
    expect(vi.getTimerCount()).toBe(1)
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})
