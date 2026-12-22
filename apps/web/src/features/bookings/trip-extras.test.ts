import { describe, expect, it } from 'vitest'
import { blankExtra, extrasFromTrip, hasOpenLine, isLineComplete, payoutFrom, validatedExtras } from './trip-extras'

const waiting = { description: 'Waiting time', quantity: 2, unitPriceEur: 50, incVat: false, vatRate: 0.1, done: true }

// docs/feature-requests/booking-extras.md
describe('trip extras', () => {
  it('starts a line at 10 % VAT, or none on a booking without VAT', () => {
    expect(blankExtra(false)).toMatchObject({ description: '', quantity: 1, unitPriceEur: undefined, vatRate: 0.1, done: false })
    expect(blankExtra(true).vatRate).toBe(0)
  })

  it('copies all but the price of an extra into its payout', () => {
    expect(payoutFrom({ ...waiting, vatRate: 0.2, payout: null })).toEqual({
      description: 'Waiting time', quantity: 2, unitPriceEur: undefined, incVat: false, vatRate: 0.2, done: false,
    })
  })

  it('can validate a line only once it has a description, a quantity and a price', () => {
    expect(isLineComplete(waiting)).toBe(true)
    expect(isLineComplete({ ...waiting, unitPriceEur: 0 })).toBe(true)
    for (const bad of [{ description: '  ' }, { quantity: undefined }, { quantity: 0 }, { unitPriceEur: undefined }, { unitPriceEur: -1 }])
      expect(isLineComplete({ ...waiting, ...bad })).toBe(false)
  })

  it('is open while a line awaits its ✓ — a payout only on a sub-contracted booking', () => {
    const openPayout = [{ ...waiting, payout: { ...waiting, done: false } }]
    expect(hasOpenLine([{ ...waiting, payout: null }], true)).toBe(false)
    expect(hasOpenLine([{ ...waiting, done: false, payout: null }], false)).toBe(true)
    expect(hasOpenLine(openPayout, true)).toBe(true)
    expect(hasOpenLine(openPayout, false)).toBe(false)
  })

  it('sends and counts only what was validated, without the form’s own flag', () => {
    const line = { description: 'Waiting time', quantity: 2, unitPriceEur: 50, incVat: false, vatRate: 0.1 }
    expect(
      validatedExtras([
        { ...waiting, payout: { ...waiting, unitPriceEur: 30 } },
        { ...waiting, payout: { ...waiting, done: false } },
        { ...waiting, done: false, payout: null },
      ]),
    ).toEqual([{ ...line, payout: { ...line, unitPriceEur: 30 } }, line])
  })

  it('reopens a saved booking with its lines validated', () => {
    const stored = { description: 'Waiting time', quantity: '2', unitPriceEur: '50', incVat: false, vatRate: '0.1' }
    expect(extrasFromTrip([{ ...stored, payout: { ...stored, unitPriceEur: '30' } }])).toEqual([
      { ...waiting, payout: { ...waiting, unitPriceEur: 30 } },
    ])
  })
})
