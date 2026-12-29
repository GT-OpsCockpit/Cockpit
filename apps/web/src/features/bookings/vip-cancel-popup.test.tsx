import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { TripEntity } from '@cockpit/shared/api'
import { useForm } from 'react-hook-form'
import { Form } from '@/components/ui/form'
import { baseTrip } from './test-fixtures'
import type { TripFormValues } from './trip-form-schema'

vi.mock('@/features/vip-providers/vip-providers-api', () => ({
  useVipProvidersList: () => ({ data: [{ id: 'vip-1', name: 'Paris VIP' }], isLoading: false }),
}))

const { VipServiceField } = await import('./vip-service-field')

function Field({ trip }: { trip?: TripEntity }) {
  const form = useForm<TripFormValues>({
    defaultValues: { pickupIata: 'CDG', vipProviderId: 'vip-1', luggageCount: 2 } as TripFormValues,
  })
  return (
    <Form {...form}>
      <VipServiceField form={form} trip={trip} />
    </Form>
  )
}

const box = () => screen.getByRole('checkbox', { hidden: true })
afterEach(cleanup)

describe('unticking VIP M&G', () => {
  const saved = baseTrip({ vipProviderId: 'vip-1', vipEmailSentAt: '2026-12-10T10:00:00.000Z' })

  it('asks first on a saved booking: No keeps it, Yes unticks it', () => {
    render(<Field trip={saved} />)
    fireEvent.click(box())
    expect(screen.getByText('Cancel the VIP M&G service?')).toBeInTheDocument()
    expect(screen.getByText(/the cancellation email/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'No, keep it' }))
    expect(box()).toBeChecked()

    fireEvent.click(box())
    fireEvent.click(screen.getByRole('button', { name: 'Yes, cancel M&G' }))
    expect(box()).not.toBeChecked()
  })

  it('says there is no email to send when the company was never asked', () => {
    render(<Field trip={baseTrip({ vipProviderId: 'vip-1', vipEmailSentAt: null })} />)
    fireEvent.click(box())
    expect(screen.getByText(/never sent the request/)).toBeInTheDocument()
  })

  it('does not ask on a new booking', () => {
    render(<Field />)
    fireEvent.click(box())
    expect(screen.queryByText('Cancel the VIP M&G service?')).not.toBeInTheDocument()
    expect(box()).not.toBeChecked()
  })
})
