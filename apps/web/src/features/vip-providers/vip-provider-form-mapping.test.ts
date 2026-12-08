import { describe, expect, it } from 'vitest'
import { toVipProviderDto, vipProviderToFormValues } from './vip-provider-form-mapping'
import { MARK_UP_PERCENTS, vipProviderFormDefaults, vipProviderFormSchema } from './vip-provider-form-schema'
import type { VipProviderEntity } from './vip-providers-api'

const provider: VipProviderEntity = {
  id: 'p1',
  name: 'Paris VIP Services',
  email: 'contact@parisvip.fr',
  phone: '+33612345678',
  countryCode: 'FR',
  airports: ['CDG', 'ORY'],
  baseRate: 250,
  paxIncluded: 2,
  luggageIncluded: 3,
  extraPaxRate: 50,
  extraLuggageRate: 20.5,
  markUpPercent: 15,
  createdAt: '2026-12-08T00:00:00.000Z',
  updatedAt: '2026-12-08T00:00:00.000Z',
}

describe('VIP provider form', () => {
  it('round-trips a provider through the form', () => {
    const dto = toVipProviderDto(vipProviderToFormValues(provider))
    const { id: _id, createdAt: _c, updatedAt: _u, ...expected } = provider
    expect(dto).toEqual(expected)
  })

  it('sends the airports upper-case and without duplicates', () => {
    const dto = toVipProviderDto({ ...vipProviderToFormValues(provider), airports: [' cdg ', 'ory', 'CDG'] })
    expect(dto.airports).toEqual(['CDG', 'ORY'])
  })

  it('accepts a complete provider', () => {
    expect(vipProviderFormSchema.safeParse(vipProviderToFormValues(provider)).success).toBe(true)
  })

  it('reports every missing field with its own message', () => {
    const result = vipProviderFormSchema.safeParse(vipProviderFormDefaults())
    expect(result.success).toBe(false)
    const paths = result.success ? [] : result.error.issues.map((i) => String(i.path[0]))
    expect(paths).toEqual(
      expect.arrayContaining([
        'name',
        'email',
        'phone',
        'countryCode',
        'airports',
        'baseRate',
        'paxIncluded',
        'luggageIncluded',
        'extraPaxRate',
        'extraLuggageRate',
        'markUpPercent',
      ]),
    )
  })

  it('refuses an airport row left blank or not a 3-letter code', () => {
    const base = vipProviderToFormValues(provider)
    expect(vipProviderFormSchema.safeParse({ ...base, airports: ['CDG', ''] }).success).toBe(false)
    expect(vipProviderFormSchema.safeParse({ ...base, airports: ['PARIS'] }).success).toBe(false)
  })

  it('offers the mark-up from 5 to 50 in steps of 5', () => {
    expect(MARK_UP_PERCENTS).toHaveLength(10)
    expect(MARK_UP_PERCENTS[0]).toBe(5)
    expect(MARK_UP_PERCENTS.at(-1)).toBe(50)
  })
})
