import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'

const useClientTrack = vi.fn()
vi.mock('@cockpit/shared/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cockpit/shared/api')>()),
  useClientTrackControllerGet: (...args: unknown[]) => useClientTrack(...args) as unknown,
}))
// The live-update stream needs a server; what matters here is which ref it listens to.
const usePublicTripEvents = vi.fn()
vi.mock('./use-public-trip-events', () => ({ usePublicTripEvents: (...args: unknown[]) => usePublicTripEvents(...args) as unknown }))

const { TrackPage } = await import('./track-page')

afterEach(() => {
  cleanup()
  useClientTrack.mockReset()
  usePublicTripEvents.mockReset()
})

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/track/:token" element={<TrackPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

const TRIP = {
  ref: 'R-CC1-26-31',
  tracking: false,
  assignmentCancelled: false,
  clientName: 'RC Monaco Jets',
  clientRef: 'CC1',
  driverName: 'Julien Petit',
  passengerName: 'Roland Degoumois',
  sticker: null as string | null,
  paxCount: 2,
  pocName: null,
  pocPhone: null,
  pickupAt: '2026-12-11T10:52:00.000Z',
  timezone: 'Europe/Paris',
  pickupLocation: 'Nice Airport T2',
  dropoffLocation: 'Hôtel Negresco',
  vehicleTypeName: 'First',
  instructions: null,
  travel: null,
  steps: [{ id: 's1', step: 'ACCEPTED', occurredAt: '2026-12-11T07:12:00.000Z' }],
}

describe('TrackPage (client link)', () => {
  it('looks the trip up by the token in the link and follows its ref live', () => {
    useClientTrack.mockReturnValue({ isLoading: false, isError: false, data: { status: 'ACTIVE', ref: TRIP.ref, trip: TRIP, eta: null } })
    renderAt('/track/abcToken')

    expect(useClientTrack.mock.calls[0][0]).toBe('abcToken')
    expect(screen.getByText('Roland Degoumois')).toBeInTheDocument()
    expect(screen.getByText(/Ref R-CC1-26-31/)).toBeInTheDocument()
    expect(usePublicTripEvents.mock.calls[0][0]).toBe('R-CC1-26-31')
  })

  // Cockpit's grey band with the wheel photo and the logo, as on the driver's
  // link and every email (branded-emails.md) — no longer the green one.
  it('opens on Cockpit’s grey band, with its logo', () => {
    useClientTrack.mockReturnValue({ isLoading: false, isError: false, data: { status: 'ACTIVE', ref: TRIP.ref, trip: TRIP, eta: null } })
    renderAt('/track/abcToken')

    const band = screen.getByRole('banner')
    expect(band).toHaveClass('bg-[#4d4d58]')
    expect(within(band).getByRole('img', { name: 'Cockpit' })).toBeInTheDocument()
    expect(within(band).getByRole('img', { name: 'GT-Ops' })).toBeInTheDocument()
    expect(within(band).getByText(/Ref R-CC1-26-31 — live tracking/)).toBeInTheDocument()
    expect(within(band).getByRole('heading', { name: 'Roland Degoumois' })).toBeInTheDocument()
  })

  it('shows the flight the trip meets: arrival or departure, tail and FBO', () => {
    const travel = { label: '✈ Departure · Private jet', main: 'NCE · Tail F-HXYZ', detail: 'FBO: Signature, Nice' }
    useClientTrack.mockReturnValue({ isLoading: false, isError: false, data: { status: 'ACTIVE', ref: TRIP.ref, trip: { ...TRIP, travel }, eta: null } })
    renderAt('/track/abcToken')
    const block = screen.getByRole('group', { name: '✈ Departure · Private jet' })
    expect(block).toHaveTextContent('NCE · Tail F-HXYZ')
    expect(block).toHaveTextContent('FBO: Signature, Nice')
  })

  it('shows no travel block off an airport or a train', () => {
    useClientTrack.mockReturnValue({ isLoading: false, isError: false, data: { status: 'ACTIVE', ref: TRIP.ref, trip: TRIP, eta: null } })
    renderAt('/track/abcToken')
    expect(screen.queryByRole('group')).not.toBeInTheDocument()
  })

  // docs/feature-requests/client-eta.md
  it('gives the ETA at destination, in local time and the client’s own', () => {
    const eta = { label: 'ETA at destination', value: '15:40 local time (09:40 New York time)' }
    useClientTrack.mockReturnValue({ isLoading: false, isError: false, data: { status: 'ACTIVE', ref: TRIP.ref, trip: TRIP, eta } })
    renderAt('/track/abcToken')
    expect(screen.getByText('ETA at destination')).toBeInTheDocument()
    expect(screen.getByText('15:40 local time (09:40 New York time)')).toBeInTheDocument()
  })

  it('shows no ETA row without an estimate', () => {
    useClientTrack.mockReturnValue({ isLoading: false, isError: false, data: { status: 'ACTIVE', ref: TRIP.ref, trip: TRIP, eta: null } })
    renderAt('/track/abcToken')
    expect(screen.queryByText(/local time \(/)).not.toBeInTheDocument()
    expect(screen.queryByText('ETA at destination')).not.toBeInTheDocument()
  })

  it('says the link expired, showing nothing of the trip', () => {
    useClientTrack.mockReturnValue({ isLoading: false, isError: false, data: { status: 'EXPIRED', ref: null, trip: null } })
    renderAt('/track/abcToken')
    expect(screen.getByText('This tracking link has expired')).toBeInTheDocument()
    expect(screen.queryByText('Roland Degoumois')).not.toBeInTheDocument()
  })

  // A cancellation with a fee keeps the booking: a reassignment brings the
  // link back, so the page must still hear about that booking.
  it('keeps following the booking once it shows as cancelled', () => {
    useClientTrack.mockReturnValue({ isLoading: false, isError: false, data: { status: 'ACTIVE', ref: TRIP.ref, trip: TRIP, eta: null } })
    const { rerender } = renderAt('/track/abcToken')
    useClientTrack.mockReturnValue({ isLoading: false, isError: false, data: { status: 'CANCELLED', ref: null, trip: null } })
    rerender(
      <MemoryRouter initialEntries={['/track/abcToken']}>
        <Routes>
          <Route path="/track/:token" element={<TrackPage />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(screen.getByText('This trip has been cancelled')).toBeInTheDocument()
    expect(usePublicTripEvents.mock.calls.at(-1)?.[0]).toBe('R-CC1-26-31')
  })

  it('says the trip was cancelled', () => {
    useClientTrack.mockReturnValue({ isLoading: false, isError: false, data: { status: 'CANCELLED', ref: null, trip: null } })
    renderAt('/track/abcToken')
    expect(screen.getByText('This trip has been cancelled')).toBeInTheDocument()
  })

  it('rejects an unknown token', () => {
    useClientTrack.mockReturnValue({ isLoading: false, isError: true, data: undefined })
    renderAt('/track/nope')
    expect(screen.getByText('This tracking link is not valid.')).toBeInTheDocument()
  })
})

// docs/feature-requests/event-sticker.md
it('opens with the sticker of an Event booking, and shows none otherwise', () => {
  const show = (sticker: string | null) => {
    useClientTrack.mockReturnValue({ isLoading: false, isError: false, data: { status: 'ACTIVE', ref: TRIP.ref, trip: { ...TRIP, sticker }, eta: null } })
    renderAt('/track/abcToken')
  }
  show('A12')
  const sticker = screen.getByText('Sticker')
  expect(screen.getByText('A12')).toBeInTheDocument()
  expect(sticker.compareDocumentPosition(screen.getByText('Account'))).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  cleanup()
  show(null)
  expect(screen.queryByText('Sticker')).not.toBeInTheDocument()
})
