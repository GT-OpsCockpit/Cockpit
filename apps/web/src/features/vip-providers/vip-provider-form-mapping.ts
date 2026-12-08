import type { VipProviderDto, VipProviderEntity } from './vip-providers-api'
import type { VipProviderFormValues } from './vip-provider-form-schema'

export function vipProviderToFormValues(provider: VipProviderEntity): VipProviderFormValues {
  return {
    name: provider.name,
    email: provider.email,
    phone: provider.phone,
    countryCode: provider.countryCode,
    airports: provider.airports.length > 0 ? provider.airports : [''],
    baseRate: String(provider.baseRate),
    paxIncluded: String(provider.paxIncluded),
    luggageIncluded: String(provider.luggageIncluded),
    extraPaxRate: String(provider.extraPaxRate),
    extraLuggageRate: String(provider.extraLuggageRate),
    markUpPercent: String(provider.markUpPercent),
  }
}

/** Shared by create and update — the form is validated complete before this runs. */
export function toVipProviderDto(values: VipProviderFormValues): VipProviderDto {
  return {
    name: values.name.trim(),
    email: values.email,
    phone: values.phone,
    countryCode: values.countryCode,
    airports: [...new Set(values.airports.map((a) => a.trim().toUpperCase()))],
    baseRate: Number(values.baseRate),
    paxIncluded: Number(values.paxIncluded),
    luggageIncluded: Number(values.luggageIncluded),
    extraPaxRate: Number(values.extraPaxRate),
    extraLuggageRate: Number(values.extraLuggageRate),
    markUpPercent: Number(values.markUpPercent),
  }
}
