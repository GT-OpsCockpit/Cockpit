import type { VipProviderDto, VipProviderEntity, VipProviderRateDto } from './vip-providers-api'
import type { VipProviderFormValues, VipRateFormValues } from './vip-provider-form-schema'

const text = (value: number | null | undefined) => (value === null || value === undefined ? '' : String(value))

function rateToFormValues(rate: VipProviderRateDto): VipRateFormValues {
  return {
    airportIata: rate.airportIata,
    baseRate: String(rate.baseRate),
    paxIncluded: String(rate.paxIncluded),
    luggageIncluded: String(rate.luggageIncluded),
    extraPaxRate: String(rate.extraPaxRate),
    extraLuggageRate: String(rate.extraLuggageRate),
    markUpPercent: String(rate.markUpPercent),
    sameForDepartures: rate.sameForDepartures,
    departureBaseRate: text(rate.departureBaseRate),
    departurePaxIncluded: text(rate.departurePaxIncluded),
    departureLuggageIncluded: text(rate.departureLuggageIncluded),
    departureExtraPaxRate: text(rate.departureExtraPaxRate),
    departureExtraLuggageRate: text(rate.departureExtraLuggageRate),
    departureMarkUpPercent: text(rate.departureMarkUpPercent),
  }
}

function rateToDto(rate: VipRateFormValues): VipProviderRateDto {
  const dto: VipProviderRateDto = {
    airportIata: rate.airportIata.trim().toUpperCase(),
    baseRate: Number(rate.baseRate),
    paxIncluded: Number(rate.paxIncluded),
    luggageIncluded: Number(rate.luggageIncluded),
    extraPaxRate: Number(rate.extraPaxRate),
    extraLuggageRate: Number(rate.extraLuggageRate),
    markUpPercent: Number(rate.markUpPercent),
    sameForDepartures: rate.sameForDepartures,
  }
  // The departures' own grid is only sent when it is not the arrivals'.
  if (!rate.sameForDepartures) {
    dto.departureBaseRate = Number(rate.departureBaseRate)
    dto.departurePaxIncluded = Number(rate.departurePaxIncluded)
    dto.departureLuggageIncluded = Number(rate.departureLuggageIncluded)
    dto.departureExtraPaxRate = Number(rate.departureExtraPaxRate)
    dto.departureExtraLuggageRate = Number(rate.departureExtraLuggageRate)
    dto.departureMarkUpPercent = Number(rate.departureMarkUpPercent)
  }
  return dto
}

export function vipProviderToFormValues(provider: VipProviderEntity): VipProviderFormValues {
  return {
    name: provider.name,
    // The catalogue holds the United States state by state ('US-CA'): the form shows one country and its Area.
    countryCode: provider.countryCode.startsWith('US-') ? 'US' : provider.countryCode,
    area: provider.countryCode.startsWith('US-') ? provider.countryCode : '',
    email: provider.email,
    phone: provider.phone,
    pricesIncludeVat: provider.pricesIncludeVat,
    rates: provider.rates.map(rateToFormValues),
  }
}

/** Shared by create and update — the form is validated complete before this runs. */
export function toVipProviderDto(values: VipProviderFormValues): VipProviderDto {
  const countryCode = values.countryCode === 'US' ? (values.area ?? '') : values.countryCode
  return {
    name: values.name.trim(),
    countryCode,
    email: values.email,
    phone: values.phone,
    // VAT-inclusive prices only exist for a provider in France.
    pricesIncludeVat: countryCode === 'FR' && values.pricesIncludeVat,
    rates: values.rates.map(rateToDto),
  }
}
