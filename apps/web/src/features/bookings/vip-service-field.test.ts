import { describe, expect, it } from 'vitest'
import { bookingAirportCodes, providersForAirports } from './vip-service-field'
import type { VipProviderEntity } from '@/features/vip-providers/vip-providers-api'

const provider = (id: string, name: string): VipProviderEntity => ({
  id,
  name,
  countryCode: 'FR',
  email: 'a@b.fr',
  phone: '+33612345678',
  pricesIncludeVat: false,
  rates: [],
  createdAt: '',
  updatedAt: '',
})

describe('VIP M&G Service on a booking', () => {
  it('looks at the pickup and the drop-off airports, once each', () => {
    expect(bookingAirportCodes('cdg', 'ORY')).toEqual(['CDG', 'ORY'])
    expect(bookingAirportCodes('CDG', 'cdg')).toEqual(['CDG'])
    expect(bookingAirportCodes('', undefined)).toEqual([])
    expect(bookingAirportCodes('Paris', 'NCE')).toEqual(['NCE'])
  })

  it('lists each registered provider once, by name, whichever airport it serves', () => {
    const b = provider('2', 'Bravo VIP')
    const a = provider('1', 'Alpha VIP')
    expect(providersForAirports([[b, a], [a], undefined]).map((p) => p.name)).toEqual(['Alpha VIP', 'Bravo VIP'])
  })
})
