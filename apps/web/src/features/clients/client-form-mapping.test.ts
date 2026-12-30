import { describe, expect, it } from 'vitest'
import { ClientEntityClientType } from '@cockpit/shared/api'
import { baseClient } from './test-fixtures'
import { clientToFormValues, toCreateClientDto, toUpdateClientDto } from './client-form-mapping'
import { clientFormDefaults } from './client-form-schema'

describe('customer type', () => {
  it('loads a saved customer type into the form, empty when there is none', () => {
    expect(clientToFormValues(baseClient({ customerType: 'Airline' })).customerType).toBe('Airline')
    expect(clientToFormValues(baseClient({ customerType: null })).customerType).toBe('')
  })

  it('sends the chosen customer type, whatever the account type', () => {
    const individual = { ...clientFormDefaults(), customerType: 'Airline' }
    expect(toCreateClientDto(individual).customerType).toBe('Airline')
    const company = { ...clientFormDefaults(), clientType: ClientEntityClientType.COMPANY, customerType: 'MICE' }
    expect(toCreateClientDto(company).customerType).toBe('MICE')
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
