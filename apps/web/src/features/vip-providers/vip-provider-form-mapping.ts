import type { VipProviderDto, VipProviderEntity } from './vip-providers-api'
import type { VipProviderFormValues } from './vip-provider-form-schema'

export function vipProviderToFormValues(provider: VipProviderEntity): VipProviderFormValues {
  return {
    name: provider.name,
    airportIata: provider.airportIata,
    airportName: provider.airportName ?? '',
    city: provider.city ?? '',
    countryCode: provider.countryCode ?? '',
    contactName: provider.contactName ?? '',
    email: provider.email,
    phone: provider.phone ?? '',
    website: provider.website ?? '',
    services: provider.services ?? '',
    notes: provider.notes ?? '',
    active: provider.active,
  }
}

/**
 * Shared by create and update. An empty optional field is sent as '' rather than
 * left out: the update is a partial one, and an omitted key would leave the old
 * value in place instead of clearing it.
 */
export function toVipProviderDto(values: VipProviderFormValues): VipProviderDto {
  return {
    name: values.name.trim(),
    airportIata: values.airportIata.trim().toUpperCase(),
    airportName: values.airportName?.trim() ?? '',
    city: values.city?.trim() ?? '',
    countryCode: values.countryCode ?? '',
    contactName: values.contactName?.trim() ?? '',
    email: values.email,
    phone: values.phone ?? '',
    website: values.website?.trim() ?? '',
    services: values.services?.trim() ?? '',
    notes: values.notes?.trim() ?? '',
    active: values.active,
  }
}
