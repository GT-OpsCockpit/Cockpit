import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { baseTrip } from '../bookings/test-fixtures'
import { QuotableTripsTable } from './quotable-trips-table'

afterEach(cleanup)

// docs/feature-requests/quote-page.md
it('shows a booking with no price, but never lets it be ticked', () => {
  const priced = baseTrip({ ref: 'R-1', priceEur: '100' })
  const unpriced = baseTrip({ ref: 'R-2', id: 'trip-2', priceEur: null })
  const onSelect = vi.fn()
  render(
    <QuotableTripsTable
      trips={[priced, unpriced]}
      selectedRefs={new Set()}
      onToggle={vi.fn()}
      onSelect={onSelect}
      hasActiveFilters={false}
      onResetFilters={vi.fn()}
    />,
  )
  expect(screen.getByText('No price')).toBeInTheDocument()
  expect(screen.getByRole('checkbox', { name: 'Select booking R-1' })).toBeEnabled()
  expect(screen.getByRole('checkbox', { name: 'Select booking R-2' })).toBeDisabled()
  fireEvent.click(screen.getByRole('checkbox', { name: 'Select all bookings' }))
  expect(onSelect).toHaveBeenCalledWith([priced])
})
