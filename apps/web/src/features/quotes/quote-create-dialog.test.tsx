import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { baseClient, baseTrip } from '../bookings/test-fixtures'
import { QuoteCreateDialog } from './quote-create-dialog'

const create = vi.fn()
vi.mock('@cockpit/shared/api', async (original) => ({
  ...(await original<object>()),
  useQuotesControllerCreate: () => ({ mutateAsync: create, isPending: false }),
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

beforeEach(() => create.mockReset().mockResolvedValue({ ref: 'Q-CC1-Q001' }))
afterEach(cleanup)

const inFrance = baseTrip({ ref: 'R-1', priceEur: '100', priceExVat: true, countryCode: 'FR', extras: [] })
const abroad = baseTrip({ ref: 'R-2', id: 'trip-2', priceEur: '50', priceExVat: true, countryCode: 'CH', extras: [] })
const open = (trips = [inFrance, abroad]) =>
  render(<QuoteCreateDialog trips={trips} account={baseClient()} onClose={vi.fn()} onCreated={vi.fn()} />)
const submit = async () => {
  fireEvent.click(screen.getByRole('button', { name: 'Create quote' }))
  await waitFor(() => expect(create).toHaveBeenCalled())
  return create.mock.calls[0][0].data
}

// docs/feature-requests/quote-page.md
describe('QuoteCreateDialog', () => {
  it('names the VAT of each line after the place, and quotes gross by default', async () => {
    open()
    expect(screen.getByText('French VAT 10%')).toBeInTheDocument()
    expect(screen.getByText('Not subject to VAT (outside France)')).toBeInTheDocument()
    expect(screen.getByText('Total Gross').nextSibling).toHaveTextContent('160.00 €')
    expect(await submit()).toMatchObject({ netOnly: false })
  })

  it('turns to net amounts', async () => {
    open()
    fireEvent.click(screen.getByRole('button', { name: 'Prices on the quote net' }))
    expect(screen.queryByText('Total Gross')).toBeNull()
    expect(screen.getByText('Total Net').nextSibling).toHaveTextContent('150.00 €')
    expect(screen.getByText('100.00 €')).toBeInTheDocument()
    expect(await submit()).toMatchObject({ netOnly: true })
  })

  it('has nothing to choose when no line has VAT', async () => {
    open([abroad])
    expect(screen.queryByRole('group', { name: /net or gross/ })).toBeNull()
    expect(await submit()).toMatchObject({ netOnly: false })
  })
})
