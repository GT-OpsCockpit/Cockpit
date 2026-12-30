import { describe, expect, it } from 'vitest'
import { forCustomer, withPrefill } from './booking-prefill'
import { tripFormDefaults } from './trip-form-schema'

describe('forCustomer', () => {
  const draft = {
    ...tripFormDefaults(),
    clientRef: 'CI1',
    eventRef: 'CC1-E001',
    sticker: 'A12',
    pocName: 'Jay',
    pocPhone: '+33612345678',
    pocEmail: 'jay@acme.test',
    emailConfirmation: true,
  }

  it('never carries an event, a POC, a sticker or the email tick over to another customer', () => {
    expect(forCustomer(draft, 'CI2')).toMatchObject({
      clientRef: 'CI2',
      eventRef: '',
      sticker: '',
      pocName: '',
      pocPhone: '',
      pocEmail: '',
      emailConfirmation: false,
    })
  })

  it('leaves the draft alone for the same customer', () => {
    expect(forCustomer(draft, 'CI1')).toEqual(draft)
  })
})

describe('withPrefill', () => {
  it('leaves Booking confirmation unticked for a prefilled customer, even over a draft that ticked it', () => {
    const draft = { ...tripFormDefaults(), emailConfirmation: true }
    const values = withPrefill(draft, { clientRef: 'CI1', clientEmail: 'desk@acme.test' })
    expect(values.clientRef).toBe('CI1')
    expect(values.emailConfirmation).toBe(false)
  })

  it('keeps the draft as it was when no customer is prefilled', () => {
    const draft = { ...tripFormDefaults(), emailConfirmation: true }
    expect(withPrefill(draft, { driverRef: 'D1' }).emailConfirmation).toBe(true)
  })
})
