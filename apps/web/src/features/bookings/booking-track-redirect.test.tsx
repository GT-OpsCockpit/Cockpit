import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useParams } from 'react-router'

const getToken = vi.fn()
vi.mock('@cockpit/shared/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cockpit/shared/api')>()),
  tripsControllerClientTrackToken: (...args: unknown[]) => getToken(...args) as unknown,
}))

const { BookingTrackRedirect } = await import('./booking-track-redirect')

afterEach(() => {
  cleanup()
  getToken.mockReset()
})

function TrackStub() {
  const { token } = useParams()
  return <p>Track page {token}</p>
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/bookings/:ref/track" element={<BookingTrackRedirect />} />
        <Route path="/track/:token" element={<TrackStub />} />
      </Routes>
    </MemoryRouter>,
  )
}

// docs/feature-requests/ref-opens-client-tracking.md
describe('BookingTrackRedirect', () => {
  it('fetches the booking’s tracking token once and lands on the client page', async () => {
    getToken.mockResolvedValue({ token: 'abcToken' })
    renderAt('/bookings/R-CI1-26-7/track')
    expect(await screen.findByText('Track page abcToken')).toBeInTheDocument()
    expect(getToken).toHaveBeenCalledTimes(1)
    expect(getToken.mock.calls[0][0]).toBe('R-CI1-26-7')
  })

  it('says so when the booking has no tracking page', async () => {
    getToken.mockRejectedValue(new Error('Trip not found'))
    renderAt('/bookings/R-NOPE/track')
    expect(await screen.findByText('No tracking page for R-NOPE.')).toBeInTheDocument()
  })
})
