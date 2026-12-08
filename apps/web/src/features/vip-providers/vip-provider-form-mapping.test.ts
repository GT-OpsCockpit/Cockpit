import { describe, expect, it } from 'vitest'
import { toVipProviderDto, vipProviderToFormValues } from './vip-provider-form-mapping'
import { vipProviderFormDefaults, vipProviderFormSchema } from './vip-provider-form-schema'
import type { VipProviderEntity } from './vip-providers-api'

const provider: VipProviderEntity = {
  id: 'p1',
  name: 'Paris VIP Services',
  airportIata: 'CDG',
  airportName: null,
  city: 'Paris',
  countryCode: 'FR',
  contactName: null,
  email: 'contact@parisvip.fr',
  phone: null,
  website: null,
  services: 'Meet & greet',
  notes: null,
  active: true,
  createdAt: '2026-12-08T00:00:00.000Z',
  updatedAt: '2026-12-08T00:00:00.000Z',
}

describe('VIP provider form', () => {
  it('turns empty optional fields into empty strings, so an edit clears them', () => {
    const values = vipProviderToFormValues(provider)
    expect(values.airportName).toBe('')
    expect(toVipProviderDto(values).airportName).toBe('')
    expect(toVipProviderDto(values).city).toBe('Paris')
  })

  it('sends the airport code in upper case', () => {
    const dto = toVipProviderDto({ ...vipProviderToFormValues(provider), airportIata: ' lbg ' })
    expect(dto.airportIata).toBe('LBG')
  })

  it('requires a provider name, a 3-letter airport code and an email', () => {
    const result = vipProviderFormSchema.safeParse(vipProviderFormDefaults())
    expect(result.success).toBe(false)
    const paths = result.success ? [] : result.error.issues.map((i) => i.path[0])
    expect(paths).toEqual(expect.arrayContaining(['name', 'airportIata', 'email']))
  })
})
