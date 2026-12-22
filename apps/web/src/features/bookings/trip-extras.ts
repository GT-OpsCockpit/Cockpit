import { z } from 'zod'
import type { TripExtraDto, TripExtraEntity, TripExtraLineDto, TripExtraLineEntity } from '@cockpit/shared/api'

/** The extras of a booking as the form holds them — docs/feature-requests/booking-extras.md. */
const extraLineSchema = z.object({
  description: z.string(),
  quantity: z.number().optional(),
  unitPriceEur: z.number().optional(),
  incVat: z.boolean(),
  vatRate: z.number(),
  /** Validated with its ✓: shown as text, counted and saved. */
  done: z.boolean(),
})
export const extrasSchema = z.array(extraLineSchema.extend({ payout: extraLineSchema.nullable() }))

export type ExtraLineValues = z.infer<typeof extraLineSchema>
export type ExtraValues = z.infer<typeof extrasSchema>[number]

export const EXTRA_VAT_RATES = [0.1, 0.2, 0]

export function blankExtra(noVat: boolean): ExtraValues {
  return { description: '', quantity: 1, unitPriceEur: undefined, incVat: false, vatRate: noVat ? 0 : 0.1, done: false, payout: null }
}

/** The payout line opened under an extra: the same line, its price left to type. */
export function payoutFrom({ description, quantity, vatRate }: ExtraValues): ExtraLineValues {
  return { description, quantity, unitPriceEur: undefined, incVat: false, vatRate, done: false }
}

export function isLineComplete(line: ExtraLineValues): boolean {
  return !!line.description.trim() && (line.quantity ?? 0) > 0 && line.unitPriceEur !== undefined && line.unitPriceEur >= 0
}

/** Whether a line still awaits its ✓ — payouts only show, so only count, on a sub-contracted booking. */
export function hasOpenLine(extras: ExtraValues[], subContractor: boolean): boolean {
  return extras.some((extra) => !extra.done || (subContractor && !!extra.payout && !extra.payout.done))
}

/** The validated lines, as the API takes them and as the totals count them. */
export function validatedExtras(extras: ExtraValues[]): TripExtraDto[] {
  const line = ({ description, quantity, unitPriceEur, incVat, vatRate }: ExtraLineValues) =>
    ({ description: description.trim(), quantity, unitPriceEur, incVat, vatRate }) as TripExtraLineDto
  return extras
    .filter((extra) => extra.done)
    .map((extra) => ({ ...line(extra), ...(extra.payout?.done && { payout: line(extra.payout) }) }))
}

export function extrasFromTrip(extras: TripExtraEntity[]): ExtraValues[] {
  const line = (stored: TripExtraLineEntity): ExtraLineValues => ({
    description: stored.description,
    quantity: Number(stored.quantity),
    unitPriceEur: Number(stored.unitPriceEur),
    incVat: stored.incVat,
    vatRate: Number(stored.vatRate),
    done: true,
  })
  return extras.map((extra) => ({ ...line(extra), payout: extra.payout && line(extra.payout) }))
}
