import { beforeEach, describe, expect, it, vi } from 'vitest'
import { toast } from 'sonner'
import { toastDispatched } from './whatsapp-off'

vi.mock('sonner', () => ({ toast: { success: vi.fn() } }))

describe('toastDispatched', () => {
  beforeEach(() => vi.mocked(toast.success).mockClear())

  it('WhatsApp on: says it was sent, nothing to copy', () => {
    toastDispatched('R-CC2-26-1', true, 'Sent.', 'Marked.')
    expect(toast.success).toHaveBeenCalledWith('Sent.')
  })

  it("WhatsApp off: says it is only marked, and copies the driver's link", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    toastDispatched('R-CC2-26-1', false, 'Sent.', 'Marked.')

    const [message, options] = vi.mocked(toast.success).mock.calls[0] as [
      string,
      { description: string; action: { label: string; onClick: () => void } },
    ]
    expect(message).toBe('Marked.')
    expect(options.description).toBe('WhatsApp is off for now: send the driver their link yourself.')
    expect(options.action.label).toBe('Copy link')
    options.action.onClick()
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/driver/R-CC2-26-1`)
    vi.unstubAllGlobals()
  })
})
