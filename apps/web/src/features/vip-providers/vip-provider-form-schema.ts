import { z } from 'zod'
import { requiredEmail, requiredPhone } from '@/lib/contact-fields'

/** The mark-up choices: 5 % to 50 %, in steps of 5. */
export const MARK_UP_PERCENTS = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50]

const IATA = /^[A-Za-z]{3}$/

/** What is wrong with a number typed in a text box (required, not negative, whole when `whole`) — null when fine. */
function amountProblem(value: string | undefined, label: string, whole: boolean): string | null {
  const v = (value ?? '').trim()
  if (v === '') return `${label} is required.`
  if (!Number.isFinite(Number(v)) || Number(v) < 0) return `${label} must be 0 or more.`
  if (whole && !Number.isInteger(Number(v))) return `${label} must be a whole number.`
  return null
}

/** The six prices of a grid — arrivals, or departures when they differ. */
export const RATE_FIELDS = [
  { key: 'baseRate', label: 'Base rate', whole: false },
  { key: 'paxIncluded', label: 'Nb Pax incl.', whole: true },
  { key: 'luggageIncluded', label: 'Nb Lugg. incl.', whole: true },
  { key: 'extraPaxRate', label: 'Extra Pax rate', whole: false },
  { key: 'extraLuggageRate', label: 'Extra Lugg. rate', whole: false },
] as const

export type RateKey = (typeof RATE_FIELDS)[number]['key']
export type DepartureKey = `departure${Capitalize<RateKey>}`
export const departureKey = (key: RateKey): DepartureKey =>
  `departure${key.charAt(0).toUpperCase()}${key.slice(1)}` as DepartureKey

/** One airport: its arrivals grid, and either "same for departures" or the departures' own grid. */
export const vipRateFormSchema = z
  .object({
    airportIata: z.string().trim().min(1, 'Airport is required.').regex(IATA, 'Enter a 3-letter IATA code (e.g. CDG).'),
    baseRate: z.string(),
    paxIncluded: z.string(),
    luggageIncluded: z.string(),
    extraPaxRate: z.string(),
    extraLuggageRate: z.string(),
    markUpPercent: z.string(),
    sameForDepartures: z.boolean(),
    departureBaseRate: z.string().optional(),
    departurePaxIncluded: z.string().optional(),
    departureLuggageIncluded: z.string().optional(),
    departureExtraPaxRate: z.string().optional(),
    departureExtraLuggageRate: z.string().optional(),
    departureMarkUpPercent: z.string().optional(),
  })
  .superRefine((rate, ctx) => {
    // Every field is required, each reporting its own message. The departures'
    // grid only counts when it is not the same as the arrivals'.
    for (const { key, label, whole } of RATE_FIELDS) {
      const problem = amountProblem(rate[key], label, whole)
      if (problem) ctx.addIssue({ code: 'custom', path: [key], message: problem })
    }
    if (!rate.markUpPercent.trim()) {
      ctx.addIssue({ code: 'custom', path: ['markUpPercent'], message: 'Mark Up % is required.' })
    }
    if (rate.sameForDepartures) return
    for (const { key, label, whole } of RATE_FIELDS) {
      const field = departureKey(key)
      const problem = amountProblem(rate[field], label, whole)
      if (problem) ctx.addIssue({ code: 'custom', path: [field], message: problem })
    }
    if (!rate.departureMarkUpPercent?.trim()) {
      ctx.addIssue({ code: 'custom', path: ['departureMarkUpPercent'], message: 'Mark Up % is required.' })
    }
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
    // Prices incl. VAT (TTC) instead of excl. VAT (HT) — a provider in France only.
    pricesIncludeVat: z.boolean(),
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
    sameForDepartures: true,
    departureBaseRate: '',
    departurePaxIncluded: '',
    departureLuggageIncluded: '',
    departureExtraPaxRate: '',
    departureExtraLuggageRate: '',
    departureMarkUpPercent: '',
  }
}

export function vipProviderFormDefaults(): VipProviderFormValues {
  return { name: '', countryCode: '', area: '', email: '', phone: '', pricesIncludeVat: false, rates: [blankRate()] }
}
