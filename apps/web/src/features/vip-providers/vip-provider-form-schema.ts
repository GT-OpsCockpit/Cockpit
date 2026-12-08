import { z } from 'zod'
import { optionalPhone, requiredEmail } from '@/lib/contact-fields'

export const vipProviderFormSchema = z.object({
  name: z.string().trim().min(1, 'Provider name is required.'),
  airportIata: z.string().trim().regex(/^[A-Za-z]{3}$/, 'Enter the airport’s 3-letter IATA code (e.g. CDG).'),
  airportName: z.string().optional(),
  city: z.string().optional(),
  countryCode: z.string().optional(),
  contactName: z.string().optional(),
  email: requiredEmail('Email is required.'),
  phone: optionalPhone(),
  website: z.string().optional(),
  services: z.string().optional(),
  notes: z.string().optional(),
  active: z.boolean(),
})

export type VipProviderFormValues = z.infer<typeof vipProviderFormSchema>

export function vipProviderFormDefaults(): VipProviderFormValues {
  return {
    name: '',
    airportIata: '',
    airportName: '',
    city: '',
    countryCode: '',
    contactName: '',
    email: '',
    phone: '',
    website: '',
    services: '',
    notes: '',
    active: true,
  }
}
