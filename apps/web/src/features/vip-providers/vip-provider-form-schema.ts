import { z } from 'zod'
import { requiredEmail, requiredPhone } from '@/lib/contact-fields'

/** The mark-up choices: 5 % to 50 %, in steps of 5. */
export const MARK_UP_PERCENTS = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50]

const IATA = /^[A-Za-z]{3}$/

/** A number typed in a text box: required, and not negative (whole when `whole`). */
function amount(label: string, whole = false) {
  return z
    .string()
    .trim()
    .min(1, `${label} is required.`)
    .refine((v) => v === '' || (Number.isFinite(Number(v)) && Number(v) >= 0), `${label} must be 0 or more.`)
    .refine((v) => !whole || v === '' || Number.isInteger(Number(v)), `${label} must be a whole number.`)
}

/** One airport and its rate grid — all required. */
export const vipRateFormSchema = z.object({
  airportIata: z.string().trim().min(1, 'Airport is required.').regex(IATA, 'Enter a 3-letter IATA code (e.g. CDG).'),
  baseRate: amount('Base rate'),
  paxIncluded: amount('Nb Pax incl.', true),
  luggageIncluded: amount('Nb Lugg. incl.', true),
  extraPaxRate: amount('Extra Pax rate'),
  extraLuggageRate: amount('Extra Lugg. rate'),
  markUpPercent: z.string().min(1, 'Mark Up % is required.'),
})

export type VipRateFormValues = z.infer<typeof vipRateFormSchema>

// Every field is required to save a provider: each one reports its own message.
export const vipProviderFormSchema = z
  .object({
    name: z.string().trim().min(1, 'Name is required.'),
    countryCode: z.string().min(1, 'Country is required.'),
    // Only for the United States, where the country is chosen by state.
    area: z.string().optional(),
    email: requiredEmail('Email is required.'),
    phone: requiredPhone('Phone is required.'),
    rates: z.array(vipRateFormSchema).min(1, 'At least one airport is required.'),
  })
  .superRefine((data, ctx) => {
    if (data.countryCode === 'US' && !data.area?.trim()) {
      ctx.addIssue({ code: 'custom', path: ['area'], message: 'Area is required for the United States.' })
    }
    const seen = new Set<string>()
    data.rates.forEach((rate, index) => {
      const code = rate.airportIata.trim().toUpperCase()
      if (!code) return
      if (seen.has(code)) {
        ctx.addIssue({ code: 'custom', path: ['rates', index, 'airportIata'], message: 'This airport is already listed.' })
      }
      seen.add(code)
    })
  })

export type VipProviderFormValues = z.infer<typeof vipProviderFormSchema>

export function blankRate(): VipRateFormValues {
  return {
    airportIata: '',
    baseRate: '',
    paxIncluded: '',
    luggageIncluded: '',
    extraPaxRate: '',
    extraLuggageRate: '',
    markUpPercent: '',
  }
}

export function vipProviderFormDefaults(): VipProviderFormValues {
  return { name: '', countryCode: '', area: '', email: '', phone: '', rates: [blankRate()] }
}
