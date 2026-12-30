import { ClientEntityBilling, type ClientEntity, type CreateClientDto, type UpdateClientDto } from '@cockpit/shared/api'
import type { ClientFormValues } from './client-form-schema'

/** Inverse of toCreateClientDto/toUpdateClientDto — prefills the edit dialog's form from an existing client. */
export function clientToFormValues(client: ClientEntity): ClientFormValues {
  return {
    clientType: client.clientType,
    contactFirstName: client.contactFirstName ?? '',
    contactLastName: client.contactLastName ?? '',
    company: client.company ?? '',
    acronym: client.acronym ?? '',
    refPoOther: client.refPoOther ?? '',
    customerType: client.customerType ?? '',
    address: client.address ?? '',
    postalCode: client.postalCode ?? '',
    city: client.city ?? '',
    countryCode: client.countryCode ?? '',
    vatNumber: client.vatNumber ?? '',
    email: client.email ?? '',
    accountingEmail: client.accountingEmail ?? '',
    billing: client.billing ?? ClientEntityBilling.ACCOUNT,
  }
}

/**
 * Shared by create and update — the API accepts the exact same field set for
 * both (see CreateClientDto/UpdateClientDto). Deliberately never sends
 * pocName/pocPhone/pocEmail: those DTO fields still exist server-side for
 * backward compatibility (ClientsService.create still falls back a blank
 * pocName to the contact's own name), but nothing in this form edits them
 * anymore — see client-form-schema.ts.
 */
function toClientDto(values: ClientFormValues): CreateClientDto {
  return {
    clientType: values.clientType,
    contactFirstName: values.contactFirstName || undefined,
    contactLastName: values.contactLastName || undefined,
    company: values.company || undefined,
    acronym: values.acronym || undefined,
    refPoOther: values.refPoOther || undefined,
    // Always sent, empty included: an empty string clears it.
    customerType: (values.customerType ?? '') as CreateClientDto['customerType'],
    address: values.address || undefined,
    postalCode: values.postalCode || undefined,
    city: values.city || undefined,
    countryCode: values.countryCode || undefined,
    vatNumber: values.vatNumber || undefined,
    // Always sent too, so that emptying one clears it.
    email: values.email ?? '',
    accountingEmail: values.accountingEmail ?? '',
    billing: values.billing,
  }
}

export function toCreateClientDto(values: ClientFormValues): CreateClientDto {
  return toClientDto(values)
}

export function toUpdateClientDto(values: ClientFormValues): UpdateClientDto {
  return toClientDto(values)
}
