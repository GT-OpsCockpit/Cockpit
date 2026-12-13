import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { estimatedEndLabel, PickupTime } from './pickup-time'
import { baseTrip } from './test-fixtures'

afterEach(cleanup)

describe('PickupTime', () => {
  // The dispatcher sits in Paris and the bookings do not: without the second
  // line, a New York pickup reads "07:00" on a list next to Riviera bookings
  // and there is nothing to compare it against (common.js:1903-1910).
  it('states the pickup in its own timezone and again in Paris', () => {
    render(
      <PickupTime
        trip={baseTrip({ timezone: 'America/New_York', pickupAt: '2026-09-01T11:00:00.000Z' })}
      />,
    )

    expect(screen.getByText(/01\/09 07:00 LT/)).toBeInTheDocument()
    expect(screen.getByText('13:00 Paris')).toBeInTheDocument()
  })

  it('still shows both lines for a booking already in Paris', () => {
    render(<PickupTime trip={baseTrip({ timezone: 'Europe/Paris', pickupAt: '2026-09-01T11:00:00.000Z' })} />)

    expect(screen.getByText(/01\/09 13:00 LT/)).toBeInTheDocument()
    expect(screen.getByText('13:00 Paris')).toBeInTheDocument()
  })

  it('follows the pickup with the estimated drop-off when asked to', () => {
    render(
      <PickupTime
        withEstimatedEnd
        trip={baseTrip({
          timezone: 'Europe/Paris',
          pickupAt: '2026-09-01T11:00:00.000Z',
          estimatedEndAt: '2026-09-01T11:40:00.000Z',
        })}
      />,
    )
    expect(screen.getByText(/→ 13:40/)).toBeInTheDocument()
  })

  it('leaves the estimate out by default and when there is none', () => {
    const trip = baseTrip({ pickupAt: '2026-09-01T11:00:00.000Z', estimatedEndAt: '2026-09-01T11:40:00.000Z' })
    render(<PickupTime trip={trip} />)
    expect(screen.queryByText(/→/)).not.toBeInTheDocument()
    cleanup()
    render(<PickupTime withEstimatedEnd trip={baseTrip({ estimatedEndAt: null })} />)
    expect(screen.queryByText(/→/)).not.toBeInTheDocument()
  })
})

describe('estimatedEndLabel', () => {
  it('flags a drop-off on the next day, in the trip’s local time', () => {
    expect(
      estimatedEndLabel({ timezone: 'Europe/Paris', pickupAt: '2026-09-01T21:30:00.000Z', estimatedEndAt: '2026-09-01T22:35:00.000Z' }),
    ).toBe('00:35 (J+1)')
    expect(
      estimatedEndLabel({ timezone: 'Europe/Paris', pickupAt: '2026-09-01T20:30:00.000Z', estimatedEndAt: '2026-09-01T21:35:00.000Z' }),
    ).toBe('23:35')
  })
})
