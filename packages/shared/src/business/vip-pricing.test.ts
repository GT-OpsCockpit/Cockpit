import { describe, expect, it } from 'vitest'
import { priceWithMarkUp } from './vip-pricing.js'

describe('priceWithMarkUp', () => {
  it('divides by (1 - mark-up) and rounds up to the next multiple of 5', () => {
    expect(priceWithMarkUp(250, 15)).toBe(295) // 294.12
    expect(priceWithMarkUp(100, 5)).toBe(110) // 105.26
    expect(priceWithMarkUp(101, 5)).toBe(110) // 106.32
    expect(priceWithMarkUp(20, 10)).toBe(25) // 22.22
    expect(priceWithMarkUp(100, 10)).toBe(115) // 111.11
    expect(priceWithMarkUp(200, 25)).toBe(270) // 266.67
    expect(priceWithMarkUp(100, 15)).toBe(120) // 117.65
  })

  it('keeps a result that already is a multiple of 5', () => {
    expect(priceWithMarkUp(40, 50)).toBe(80)
    expect(priceWithMarkUp(100, 20)).toBe(125)
    expect(priceWithMarkUp(70, 30)).toBe(100)
    expect(priceWithMarkUp(90, 10)).toBe(100)
  })

  it('gives 0 for a rate of 0', () => {
    expect(priceWithMarkUp(0, 20)).toBe(0)
  })
})
