import { describe, expect, it } from 'vitest'
import { toVipProviderDto, vipProviderToFormValues } from './vip-provider-form-mapping'
import { MARK_UP_PERCENTS, vipProviderFormDefaults, vipProviderFormSchema } from './vip-provider-form-schema'
import type { VipProviderEntity } from './vip-providers-api'

const provider: VipProviderEntity = {
  id: 'p1',
  name: 'Paris VIP Services',
  countryCode: 'FR',
  email: 'contact@parisvip.fr',
  phone: '+33612345678',
  pricesIncludeVat: false,
  rates: [
    {
      airportIata: 'CDG',
      baseRate: 250,
      paxIncluded: 2,
      luggageIncluded: 3,
      extraPaxRate: 50,
      extraLuggageRate: 20.5,
      markUpPercent: 15,
      sameForDepartures: true,
    },
    {
      airportIata: 'ORY',
      baseRate: 180,
      paxIncluded: 2,
      luggageIncluded: 2,
      extraPaxRate: 40,
      extraLuggageRate: 15,
      markUpPercent: 20,
      sameForDepartures: false,
      departureBaseRate: 200,
      departurePaxIncluded: 3,
      departureLuggageIncluded: 4,
      departureExtraPaxRate: 45,
      departureExtraLuggageRate: 18,
      departureMarkUpPercent: 25,
    },
  ],
  createdAt: '2026-12-08T00:00:00.000Z',
  updatedAt: '2026-12-08T00:00:00.000Z',
}

describe('VIP provider form', () => {
  it('round-trips a provider, each airport keeping its own arrivals and departures grids', () => {
    const dto = toVipProviderDto(vipProviderToFormValues(provider))
    expect(dto).toEqual({
      name: provider.name,
      countryCode: provider.countryCode,
      email: provider.email,
      phone: provider.phone,
      pricesIncludeVat: false,
      rates: provider.rates,
    })
  })

  it('sends no departures grid when they are the same as the arrivals', () => {
    const values = vipProviderToFormValues(provider)
    values.rates[1] = { ...values.rates[1], sameForDepartures: true }
    const rate = toVipProviderDto(values).rates[1]
    expect(rate.sameForDepartures).toBe(true)
    expect(rate.departureBaseRate).toBeUndefined()
    expect(rate.departureMarkUpPercent).toBeUndefined()
  })

  it('sends the airport codes upper-case', () => {
    const values = vipProviderToFormValues(provider)
    values.rates[0].airportIata = ' cdg '
    expect(toVipProviderDto(values).rates[0].airportIata).toBe('CDG')
  })

  it('keeps "incl. VAT" only for a provider in France', () => {
    const values = { ...vipProviderToFormValues(provider), pricesIncludeVat: true }
    expect(toVipProviderDto(values).pricesIncludeVat).toBe(true)
    expect(toVipProviderDto({ ...values, countryCode: 'MC' }).pricesIncludeVat).toBe(false)
  })

  it('shows the United States as one country with its Area, and stores the state code', () => {
    const us: VipProviderEntity = { ...provider, countryCode: 'US-CA' }
    const values = vipProviderToFormValues(us)
    expect(values.countryCode).toBe('US')
    expect(values.area).toBe('US-CA')
    expect(toVipProviderDto(values).countryCode).toBe('US-CA')
    expect(vipProviderFormSchema.safeParse(values).success).toBe(true)
  })

  it('needs an Area once the United States is chosen', () => {
    const values = { ...vipProviderToFormValues(provider), countryCode: 'US', area: '' }
    const result = vipProviderFormSchema.safeParse(values)
    expect(result.success).toBe(false)
    expect(result.success ? [] : result.error.issues.map((i) => i.path.join('.'))).toContain('area')
  })

  it('accepts a complete provider', () => {
    expect(vipProviderFormSchema.safeParse(vipProviderToFormValues(provider)).success).toBe(true)
  })

  it('reports every missing field with its own message', () => {
    const result = vipProviderFormSchema.safeParse(vipProviderFormDefaults())
    expect(result.success).toBe(false)
    const paths = result.success ? [] : result.error.issues.map((i) => i.path.join('.'))
    expect(paths).toEqual(
      expect.arrayContaining([
        'name',
        'countryCode',
        'email',
        'phone',
        'rates.0.airportIata',
        'rates.0.baseRate',
        'rates.0.paxIncluded',
        'rates.0.luggageIncluded',
        'rates.0.extraPaxRate',
        'rates.0.extraLuggageRate',
        'rates.0.markUpPercent',
      ]),
    )
    // Departures are the same as the arrivals by default: nothing to fill in there.
    expect(paths.some((p) => p.includes('departure'))).toBe(false)
  })

  it('asks for the departures grid, field by field, once it is not the same as the arrivals', () => {
    const values = vipProviderToFormValues(provider)
    values.rates[0] = {
      ...values.rates[0],
      sameForDepartures: false,
      departureBaseRate: '',
      departurePaxIncluded: '',
      departureLuggageIncluded: '',
      departureExtraPaxRate: '',
      departureExtraLuggageRate: '',
      departureMarkUpPercent: '',
    }
    const result = vipProviderFormSchema.safeParse(values)
    expect(result.success).toBe(false)
    const paths = result.success ? [] : result.error.issues.map((i) => i.path.join('.'))
    expect(paths).toEqual(
      expect.arrayContaining([
        'rates.0.departureBaseRate',
        'rates.0.departurePaxIncluded',
        'rates.0.departureLuggageIncluded',
        'rates.0.departureExtraPaxRate',
        'rates.0.departureExtraLuggageRate',
        'rates.0.departureMarkUpPercent',
      ]),
    )
  })

  it('refuses an airport that is not a 3-letter code, or listed twice', () => {
    const values = vipProviderToFormValues(provider)
    expect(
      vipProviderFormSchema.safeParse({ ...values, rates: [{ ...values.rates[0], airportIata: 'PARIS' }] }).success,
    ).toBe(false)
    expect(
      vipProviderFormSchema.safeParse({ ...values, rates: [values.rates[0], { ...values.rates[1], airportIata: 'cdg' }] })
        .success,
    ).toBe(false)
  })

  it('offers the mark-up from 5 to 50 in steps of 5', () => {
    expect(MARK_UP_PERCENTS).toHaveLength(10)
    expect(MARK_UP_PERCENTS[0]).toBe(5)
    expect(MARK_UP_PERCENTS.at(-1)).toBe(50)
  })
})
