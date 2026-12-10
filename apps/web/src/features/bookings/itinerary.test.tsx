import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { Itinerary } from './itinerary'
import { baseTrip } from './test-fixtures'

afterEach(cleanup)

// The flight is what the driver is actually waiting on at an airport pickup,
// which is why the legacy printed it under the itinerary rather than leaving
// it inside the booking form (itineraryCell, common.js:2618-2626).
describe('Itinerary', () => {
  it('shows the flight number under the route', () => {
    render(<Itinerary trip={baseTrip({ flightNumber: 'AF1234' })} />)
    expect(screen.getByText('AF1234')).toBeInTheDocument()
  })

  it('shows nothing extra for a booking with no flight', () => {
    render(<Itinerary trip={baseTrip({ flightNumber: null })} />)
    expect(screen.queryByText(/AF\d+/)).not.toBeInTheDocument()
  })
})

describe('Itinerary — VIP M&G status', () => {
  it('shows nothing when no VIP service is booked', () => {
    render(<Itinerary trip={baseTrip({ flightNumber: 'AF1', vipProviderId: null })} />)
    expect(screen.queryByText(/M&G/)).not.toBeInTheDocument()
  })

  it('is red until the provider has validated', () => {
    render(<Itinerary trip={baseTrip({ flightNumber: 'AF1', vipProviderId: 'p1' })} />)
    expect(screen.getByText('M&G Service')).toHaveClass('text-red-600')
  })

  it('turns green, with the meeting point on hover, once validated', () => {
    render(
      <Itinerary
        trip={baseTrip({
          vipProviderId: 'p1',
          vipConfirmedAt: '2026-12-10T10:00:00.000Z',
          vipMeetingPoint: 'Hall 2F',
          vipContactPhone: '+33612345678',
        })}
      />,
    )
    const label = screen.getByText('M&G Service')
    expect(label).toHaveClass('text-green-600')
    expect(label).toHaveAttribute('title', expect.stringContaining('Hall 2F'))
  })
})
