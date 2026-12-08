import type { VipProviderDto, VipProviderEntity } from './vip-providers-api'
import type { VipProviderFormValues } from './vip-provider-form-schema'

export function vipProviderToFormValues(provider: VipProviderEntity): VipProviderFormValues {
  return {
    name: provider.name,
    countryCode: provider.countryCode,
    email: provider.email,
    phone: provider.phone,
    rates: provider.rates.map((rate) => ({
      airportIata: rate.airportIata,
      baseRate: String(rate.baseRate),
      paxIncluded: String(rate.paxIncluded),
      luggageIncluded: String(rate.luggageIncluded),
      extraPaxRate: String(rate.extraPaxRate),
      extraLuggageRate: String(rate.extraLuggageRate),
      markUpPercent: String(rate.markUpPercent),
    })),
  }
}

/** Shared by create and update — the form is validated complete before this runs. */
export function toVipProviderDto(values: VipProviderFormValues): VipProviderDto {
  return {
    name: values.name.trim(),
    countryCode: values.countryCode,
    email: values.email,
    phone: values.phone,
    rates: values.rates.map((rate) => ({
      airportIata: rate.airportIata.trim().toUpperCase(),
      baseRate: Number(rate.baseRate),
      paxIncluded: Number(rate.paxIncluded),
      luggageIncluded: Number(rate.luggageIncluded),
      extraPaxRate: Number(rate.extraPaxRate),
      extraLuggageRate: Number(rate.extraLuggageRate),
      markUpPercent: Number(rate.markUpPercent),
    })),
  }
}
