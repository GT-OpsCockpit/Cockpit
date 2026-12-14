import { describe, expect, it } from 'vitest'
import { CUSTOMER_TYPES, DEFAULT_CUSTOMER_TYPE } from './customer-types.js'

describe('customer types', () => {
  it('is one list, and a new account starts as a Private Jet Company', () => {
    expect(CUSTOMER_TYPES).toEqual([
      'MICE',
      'DMC',
      'Luxury Event Agency',
      'Internal Event department',
      'Luxury Maison HJ',
      'Luxury Maison Fashion',
      'Private Jet Company',
      'Airline',
      'Limo company',
      'Company',
    ])
    expect(DEFAULT_CUSTOMER_TYPE).toBe('Private Jet Company')
    expect(CUSTOMER_TYPES).toContain(DEFAULT_CUSTOMER_TYPE)
  })
})
