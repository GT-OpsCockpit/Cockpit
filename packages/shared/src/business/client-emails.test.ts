import { describe, expect, it } from 'vitest'
import { confirmationRecipients, invoiceRecipient } from './client-emails.js'

describe('confirmationRecipients', () => {
  it('is the account main email, plus the POC picked on the booking', () => {
    expect(confirmationRecipients('desk@acme.test', null)).toEqual(['desk@acme.test'])
    expect(confirmationRecipients('desk@acme.test', 'jay@acme.test')).toEqual(['desk@acme.test', 'jay@acme.test'])
    expect(confirmationRecipients('', 'jay@acme.test')).toEqual(['jay@acme.test'])
    expect(confirmationRecipients(null, undefined)).toEqual([])
  })

  it('names the same address once, whatever its capitals or spaces', () => {
    expect(confirmationRecipients('desk@acme.test', ' Desk@Acme.test ')).toEqual(['desk@acme.test'])
  })
})

describe('invoiceRecipient', () => {
  it('is the accounting email, else the main one, else the legacy POC email', () => {
    const client = { accountingEmail: 'invoices@acme.test', email: 'desk@acme.test', pocEmail: 'poc@acme.test' }
    expect(invoiceRecipient(client)).toBe('invoices@acme.test')
    expect(invoiceRecipient({ ...client, accountingEmail: null })).toBe('desk@acme.test')
    expect(invoiceRecipient({ ...client, accountingEmail: null, email: null })).toBe('poc@acme.test')
    expect(invoiceRecipient({})).toBe('')
  })
})
