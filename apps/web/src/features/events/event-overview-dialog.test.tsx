import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import type { ClientEventEntity } from '@cockpit/shared/api'

const validate = vi.fn()
const reopen = vi.fn()
let figures: Record<string, number> | undefined
vi.mock('@cockpit/shared/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cockpit/shared/api')>()),
  useClientEventsControllerOverview: () => ({ data: figures, isError: false }),
  useClientEventsControllerValidate: () => ({ mutateAsync: validate, isPending: false }),
  useClientEventsControllerReopen: () => ({ mutateAsync: reopen, isPending: false }),
  useTripsControllerList: () => ({ data: [] }),
}))

const { EventOverviewDialog } = await import('./event-overview-dialog')

const eventOn = (startDate: string, endDate: string, validatedAt: string | null = null) =>
  ({
    ref: 'CC8-E001',
    name: 'Gala',
    client: { ref: 'CC8', name: 'Luxe Agency' },
    validatedAt,
    places: [{ id: 'p1', countryCode: 'FR', area: 'Nice', startDate, endDate }],
  }) as unknown as ClientEventEntity
const PAST = ['2020-06-01T00:00:00.000Z', '2020-06-03T00:00:00.000Z'] as const
const FUTURE = ['2100-06-01T00:00:00.000Z', '2100-06-03T00:00:00.000Z'] as const

const onChanged = vi.fn()
const show = (event: ClientEventEntity) =>
  render(
    <MemoryRouter>
      <EventOverviewDialog event={event} onOpenChange={vi.fn()} onEdit={vi.fn()} onChanged={onChanged} />
    </MemoryRouter>,
  )

beforeEach(() => {
  figures = { bookings: 3, billable: 2, unfinished: 1, invoiced: 0, totalHT: 200, totalTTC: 220 }
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('EventOverviewDialog', () => {
  it('shows the totals, warns about what is not completed, and validates an event that is over', async () => {
    const saved = eventOn(...PAST, '2020-06-05T00:00:00.000Z')
    validate.mockResolvedValue(saved)
    show(eventOn(...PAST))
    expect(screen.getByText('200.00 €')).toBeInTheDocument()
    expect(screen.getByText('220.00 €')).toBeInTheDocument()
    expect(screen.getByText(/^1 booking is not completed/)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Validate for Invoicing' }))
    await waitFor(() => expect(onChanged).toHaveBeenCalledWith('CC8-E001', saved))
    expect(validate).toHaveBeenCalledWith({ ref: 'CC8-E001' })
  })

  it('cannot be validated before its last date has passed', () => {
    show(eventOn(...FUTURE))
    expect(screen.queryByRole('button', { name: 'Validate for Invoicing' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Edit event' })).toBeInTheDocument()
  })

  it('once validated, leads to Invoicing, and reopens only while nothing is invoiced', () => {
    const validated = eventOn(...PAST, '2020-06-05T00:00:00.000Z')
    show(validated)
    expect(screen.getByRole('link', { name: 'Open Invoicing' })).toHaveAttribute('href', '/invoicing')
    expect(screen.getByRole('button', { name: 'Reopen' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Edit event' })).toBeNull()

    cleanup()
    figures = { ...figures!, invoiced: 1 }
    show(validated)
    expect(screen.queryByRole('button', { name: 'Reopen' })).toBeNull()
  })
})
