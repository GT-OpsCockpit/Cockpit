import { describe, expect, it } from 'vitest'
import { ClientEntityClientType } from '@cockpit/shared/api'
import { baseClient } from './test-fixtures'
import { clientToFormValues, toCreateClientDto, toUpdateClientDto } from './client-form-mapping'
import { clientFormDefaults } from './client-form-schema'

describe('clientToFormValues', () => {
  it('reduces eventStartDate/eventEndDate to a plain date, not the full ISO instant Prisma serializes them as', () => {
    const client = baseClient({
      clientType: ClientEntityClientType.EVENT,
      eventStartDate: '2027-06-01T00:00:00.000Z',
      eventEndDate: '2027-06-03T00:00:00.000Z',
    })
    const values = clientToFormValues(client)
    // <input type="date"> only accepts YYYY-MM-DD — a full ISO instant is
    // silently rejected by the browser and the field renders empty.
    expect(values.eventStartDate).toBe('2027-06-01')
    expect(values.eventEndDate).toBe('2027-06-03')
  })

  it('falls back to an empty string when the dates are null', () => {
    const client = baseClient({ clientType: ClientEntityClientType.EVENT, eventStartDate: null, eventEndDate: null })
    const values = clientToFormValues(client)
    expect(values.eventStartDate).toBe('')
    expect(values.eventEndDate).toBe('')
  })
})

describe('customer type', () => {
  it('loads a saved customer type into the form, empty when there is none', () => {
    expect(clientToFormValues(baseClient({ customerType: 'Airline' })).customerType).toBe('Airline')
    expect(clientToFormValues(baseClient({ customerType: null })).customerType).toBe('')
  })

  it('sends the chosen customer type, whatever the account type', () => {
    const individual = { ...clientFormDefaults(), customerType: 'Airline' }
    expect(toCreateClientDto(individual).customerType).toBe('Airline')
    const events = { ...clientFormDefaults(), clientType: ClientEntityClientType.EVENT, customerType: 'MICE' }
    expect(toCreateClientDto(events).customerType).toBe('MICE')
  })

  it('starts a new account as a Private Jet Company', () => {
    expect(clientFormDefaults().customerType).toBe('Private Jet Company')
  })
})

describe('emails', () => {
  it('loads and sends the accounting email beside the main one', () => {
    const values = clientToFormValues(baseClient({ email: 'desk@acme.test', accountingEmail: 'invoices@acme.test' }))
    expect(values).toMatchObject({ email: 'desk@acme.test', accountingEmail: 'invoices@acme.test' })
    expect(toUpdateClientDto(values)).toMatchObject({ email: 'desk@acme.test', accountingEmail: 'invoices@acme.test' })
  })

  it('says an emptied email explicitly, so that it is cleared', () => {
    const values = { ...clientToFormValues(baseClient()), email: '', accountingEmail: '' }
    expect(toUpdateClientDto(values)).toMatchObject({ email: '', accountingEmail: '' })
  })
})
