import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ClientEventEntity } from '@cockpit/shared/api'
import { EventsTable } from './events-table'

afterEach(cleanup)

const eventOf = (ref: string, validatedAt: string | null = null) =>
  ({
    ref,
    name: `Gala ${ref}`,
    client: { ref: 'CC8', name: 'Luxe Agency' },
    validatedAt,
    places: [{ id: ref, countryCode: 'FR', area: 'Nice', startDate: '2100-06-01T00:00:00.000Z', endDate: '2100-06-03T00:00:00.000Z' }],
  }) as unknown as ClientEventEntity

const first = eventOf('CC8-E001')
const second = eventOf('CC8-E002')

function show(activeRef: string | null, events = [first, second]) {
  const onActivate = vi.fn()
  render(
    <EventsTable events={events} loading={false} activeRef={activeRef} onActivate={onActivate} onOverview={vi.fn()} onEdit={vi.fn()} />,
  )
  return onActivate
}

describe('EventsTable — the event new bookings are made for', () => {
  it('ticks the active event only, and ticking another one takes its place', () => {
    const onActivate = show('CC8-E001')
    expect(screen.getByRole('checkbox', { name: 'Select CC8-E001' })).toBeChecked()
    const other = screen.getByRole('checkbox', { name: 'Select CC8-E002' })
    expect(other).not.toBeChecked()
    fireEvent.click(other)
    expect(onActivate).toHaveBeenCalledWith(second)
  })

  it('unticks back to no event', () => {
    const onActivate = show('CC8-E001')
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select CC8-E001' }))
    expect(onActivate).toHaveBeenCalledWith(null)
  })

  it('has no tick for a validated event, which takes no more bookings', () => {
    show(null, [eventOf('CC8-E003', '2100-06-05T00:00:00.000Z')])
    expect(screen.queryByRole('checkbox')).toBeNull()
  })
})
