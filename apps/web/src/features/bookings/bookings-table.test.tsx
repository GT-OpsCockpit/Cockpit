import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { toast } from 'sonner'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { TooltipProvider } from '@/components/ui/tooltip'
import { BookingsTable } from './bookings-table'
import { DispatchButton } from './trip-actions-cell'
import { baseTrip } from './test-fixtures'

vi.mock('sonner', () => ({ toast: { warning: vi.fn(), success: vi.fn(), error: vi.fn() } }))

afterEach(() => {
  cleanup()
  vi.mocked(toast.warning).mockClear()
})

// Regression coverage for the "driver/véhicule manquant" fix (session 8, item #7
// of the Bookings handoffs) — the legacy opened a per-field quick-popup here;
// v2 instead warns and routes to the full edit dialog rather than letting the
// click through to a dispatch-driver call the server would reject with a 400.
describe('DispatchButton', () => {
  it('warns and routes to Edit instead of dispatching, when a Local job is missing its driver/vehicle', () => {
    const onDispatch = vi.fn()
    const onEdit = vi.fn()
    const trip = baseTrip({ driverId: null, fleetVehicleId: null })
    render(<DispatchButton trip={trip} isLocal onDispatch={onDispatch} onEdit={onEdit} />)

    fireEvent.click(screen.getByRole('button'))

    expect(toast.warning).toHaveBeenCalledWith('Assign a driver and a vehicle before sending to the driver')
    expect(onEdit).toHaveBeenCalledWith(trip)
    expect(onDispatch).not.toHaveBeenCalled()
  })

  it('dispatches directly once both driver and vehicle are assigned', () => {
    const onDispatch = vi.fn()
    const onEdit = vi.fn()
    const trip = baseTrip({ driverId: 'driver-1', fleetVehicleId: 'vehicle-1', dispatched: false })
    render(<DispatchButton trip={trip} isLocal onDispatch={onDispatch} onEdit={onEdit} />)

    fireEvent.click(screen.getByRole('button'))

    expect(onDispatch).toHaveBeenCalledWith(trip)
    expect(onEdit).not.toHaveBeenCalled()
    expect(toast.warning).not.toHaveBeenCalled()
  })

  it('warns and opens the assign popup for a Farm-out job with nobody assigned', () => {
    const onDispatch = vi.fn()
    const onEdit = vi.fn()
    const trip = baseTrip({ driverId: null, partnerId: null, directPartnerId: null, fleetVehicleId: null })
    render(<DispatchButton trip={trip} isLocal={false} onDispatch={onDispatch} onEdit={onEdit} />)

    fireEvent.click(screen.getByRole('button'))

    expect(onDispatch).not.toHaveBeenCalled()
    expect(onEdit).toHaveBeenCalledWith(trip)
    expect(toast.warning).toHaveBeenCalled()
  })

  it('sends a Farm-out job straight away once a partner company is assigned', () => {
    const onDispatch = vi.fn()
    const onEdit = vi.fn()
    const trip = baseTrip({ driverId: null, directPartnerId: 'partner-1', fleetVehicleId: null })
    render(<DispatchButton trip={trip} isLocal={false} onDispatch={onDispatch} onEdit={onEdit} />)

    fireEvent.click(screen.getByRole('button'))

    expect(onDispatch).toHaveBeenCalledWith(trip)
    expect(onEdit).not.toHaveBeenCalled()
  })

  it('is disabled — and does nothing on click — once already dispatched', () => {
    const onDispatch = vi.fn()
    const onEdit = vi.fn()
    const trip = baseTrip({ driverId: 'driver-1', fleetVehicleId: 'vehicle-1', dispatched: true })
    render(<DispatchButton trip={trip} isLocal onDispatch={onDispatch} onEdit={onEdit} />)

    const button = screen.getByRole('button')
    expect(button).toBeDisabled()
    fireEvent.click(button)
    expect(onDispatch).not.toHaveBeenCalled()
    expect(onEdit).not.toHaveBeenCalled()
  })
})

// The Vehicle column is hidden on a phone.
it('tells the vehicle type and the pax under the itinerary on a phone', () => {
  const trip = baseTrip({ vehicleType: { id: 'v1', name: 'Van', maxPax: 7 } as never, paxCount: 5 })
  const noop = vi.fn()
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <TooltipProvider>
          <BookingsTable trips={[trip]} variant="local" onEdit={noop} onCancel={noop} onDispatch={noop} onAdvance={noop} onNameboard={noop} />
        </TooltipProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  expect(screen.getByText('Van · 5 pax')).toHaveClass('md:hidden')
})
