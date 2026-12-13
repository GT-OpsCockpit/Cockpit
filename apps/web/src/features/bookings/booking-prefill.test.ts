import { describe, expect, it } from 'vitest'
import { withPrefill } from './booking-prefill'
import { tripFormDefaults } from './trip-form-schema'

describe('withPrefill', () => {
  it('ticks Booking confirmation for a customer with a POC email', () => {
    const values = withPrefill(tripFormDefaults(), { clientRef: 'CI1', clientPocEmail: 'ops@acme.test' })
    expect(values.clientRef).toBe('CI1')
    expect(values.emailConfirmation).toBe(true)
  })

  it('leaves it unticked when the customer has none', () => {
    expect(withPrefill(tripFormDefaults(), { clientRef: 'CI1', clientPocEmail: null }).emailConfirmation).toBe(false)
  })

  it('keeps the draft as it was when no customer is prefilled', () => {
    const draft = { ...tripFormDefaults(), emailConfirmation: true }
    expect(withPrefill(draft, { driverRef: 'D1' }).emailConfirmation).toBe(true)
  })
})
