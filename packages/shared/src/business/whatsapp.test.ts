import { describe, expect, it } from 'vitest'
import { whatsappText, whatsappUrl } from './whatsapp.js'

describe('whatsappText', () => {
  it('drops the partner rate, whatever the dispatcher typed in it, and keeps the rest', () => {
    const text = whatsappText('NEW BOOKING - R-1', 'Ref: R-1\nPartner rate: 180.00€ VAT Incl.\nInfo: Gate B', '\n\nConfirm: https://x/c')
    expect(text).toBe('NEW BOOKING - R-1\n\nRef: R-1\nInfo: Gate B\n\nConfirm: https://x/c')
    expect(whatsappText('S', '  partner rate : 200\nRef: R-1')).toBe('S\n\nRef: R-1')
  })

  it("uses WhatsApp's own bold", () => {
    expect(whatsappText('S', 'has been **Updated**, see')).toBe('S\n\nhas been *Updated*, see')
  })
})

it('whatsappUrl opens the app on the number, with the message encoded', () => {
  expect(whatsappUrl('+41 78 672 00 00', 'Tom & Co\nhttps://x/?t=1')).toBe(
    'whatsapp://send?phone=41786720000&text=Tom%20%26%20Co%0Ahttps%3A%2F%2Fx%2F%3Ft%3D1',
  )
})
