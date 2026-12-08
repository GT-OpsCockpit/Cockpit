import { describe, expect, it } from 'vitest'
import { BOARD_HEIGHT, BOARD_WIDTH, boardLayout, boardName } from './nameboard-compose'

describe('boardLayout', () => {
  it('fits a wide logo inside the upper area, centred, without distorting it', () => {
    const { logo } = boardLayout(1000, 250)
    expect(logo.width / logo.height).toBeCloseTo(4, 1)
    expect(logo.width).toBeLessThanOrEqual(BOARD_WIDTH * 0.8)
    expect(Math.abs(logo.x + logo.width / 2 - BOARD_WIDTH / 2)).toBeLessThanOrEqual(1)
  })

  it('fits a tall logo by its height, and keeps the name below the logo', () => {
    const { logo, textCenterY } = boardLayout(200, 800)
    expect(logo.height).toBeLessThanOrEqual(BOARD_HEIGHT * 0.45)
    expect(logo.y + logo.height).toBeLessThan(textCenterY)
  })
})

describe('boardName', () => {
  it('prints the name in capitals, trimmed', () => {
    expect(boardName('  Jean Dupont ')).toBe('JEAN DUPONT')
    expect(boardName('élodie müller')).toBe('ÉLODIE MÜLLER')
  })
})
