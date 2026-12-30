import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

const partnerDraft = vi.fn()
const driverDraft = vi.fn()
const sendPartner = vi.fn()
const dispatchDriver = vi.fn()
const openWhatsapp = vi.fn()
const toast = { success: vi.fn(), warning: vi.fn(), error: vi.fn(), info: vi.fn() }
let whatsappEnabled = false

vi.mock('@cockpit/shared/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cockpit/shared/api')>()),
  getBaseUrl: () => 'https://cockpit.example.test',
  tripsControllerSubcontractEmail: partnerDraft,
  tripsControllerSendSubcontractEmail: sendPartner,
  tripsControllerDriverEmail: driverDraft,
  tripsControllerDispatchDriver: dispatchDriver,
  useMetaControllerGetMeta: () => ({ data: { whatsappEnabled } }),
}))
vi.mock('@/lib/open-whatsapp', () => ({ openWhatsapp }))
vi.mock('sonner', () => ({ toast }))

const { SendBookingDialog } = await import('./send-booking-dialog')

const LINKS = '\n\nConfirm this booking: https://x/confirm'
const DRAFT = {
  to: 'dispatch@rivieravtc.fr',
  subject: 'NEW BOOKING - R-1',
  body: 'Ref: R-1\nPartner rate: 180.00€ VAT Incl.',
  whatsapp: { name: 'Marc Keller', phone: '+41780000000', linksText: LINKS },
}
const DRIVER_DRAFT = {
  to: 'paul@example.com',
  subject: 'NEW BOOKING - R-1',
  body: 'Dear Paul',
  whatsapp: { name: 'Paul Martin', phone: '+33600000000', linksText: '' },
}

beforeEach(() => {
  sendPartner.mockResolvedValue({ ok: true, to: DRAFT.to, whatsappTo: null, whatsappWarning: null })
  dispatchDriver.mockResolvedValue({})
})
afterEach(() => {
  cleanup()
  vi.resetAllMocks()
  whatsappEnabled = false
})

const onOpenChange = vi.fn()
const show = (to: 'driver' | 'partner', kind: 'assigned' | 'updated' = 'assigned') =>
  render(<SendBookingDialog target={{ ref: 'R-1', to, kind }} onOpenChange={onOpenChange} />)
const click = async (name: string) => fireEvent.click(await screen.findByRole('button', { name }))

// docs/feature-requests/email-and-whatsapp.md. Nothing leaves without a click.
describe('SendBookingDialog — partner', () => {
  it('emails what was reviewed, then opens WhatsApp on the same message without the rate', async () => {
    partnerDraft.mockResolvedValue(DRAFT)
    show('partner')
    fireEvent.change(await screen.findByLabelText('Message'), {
      target: { value: 'Ref: R-1\nPartner rate: 200\nBring a child seat' },
    })
    expect(sendPartner).not.toHaveBeenCalled()
    expect(openWhatsapp).not.toHaveBeenCalled()

    await click('Send email + WhatsApp')
    expect(await screen.findByText('Email sent')).toBeInTheDocument()
    expect(sendPartner).toHaveBeenCalledWith('R-1', {
      kind: 'assigned',
      subject: DRAFT.subject,
      body: 'Ref: R-1\nPartner rate: 200\nBring a child seat',
    })
    expect(openWhatsapp).toHaveBeenCalledExactlyOnceWith(
      '+41780000000',
      `NEW BOOKING - R-1\n\nRef: R-1\nBring a child seat${LINKS}`,
    )
    // "Opened", never "sent": and the window waits for Done.
    expect(screen.getByText('WhatsApp opened')).toBeInTheDocument()
    expect(onOpenChange).not.toHaveBeenCalled()
    await click('Open WhatsApp again')
    expect(openWhatsapp).toHaveBeenCalledTimes(2)
    await click('Done')
    expect(onOpenChange).toHaveBeenCalledWith(false)
    expect(toast.info).not.toHaveBeenCalled()
  })

  it('does not open WhatsApp by itself when the email fails, but lets it be opened', async () => {
    partnerDraft.mockResolvedValue(DRAFT)
    sendPartner.mockRejectedValue(new Error('SMTP down'))
    show('partner')
    await click('Send email + WhatsApp')
    expect(await screen.findByRole('alert')).toHaveTextContent('The email did not go out.')
    expect(openWhatsapp).not.toHaveBeenCalled()
    await click('Open WhatsApp')
    expect(openWhatsapp).toHaveBeenCalledOnce()
    expect(screen.queryByText('Email sent')).not.toBeInTheDocument()
  })

  it('sends the email alone, and says why, without a mobile number', async () => {
    partnerDraft.mockResolvedValue({ ...DRAFT, whatsapp: null })
    show('partner')
    expect(await screen.findByText('No mobile number on file for this partner: email only.')).toBeInTheDocument()
    await click('Send email')
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    expect(openWhatsapp).not.toHaveBeenCalled()
  })

  it('leaves WhatsApp to the server when it sends it itself', async () => {
    whatsappEnabled = true
    partnerDraft.mockResolvedValue({ ...DRAFT, whatsapp: null })
    sendPartner.mockResolvedValue({ ok: true, to: DRAFT.to, whatsappTo: '+41780000000', whatsappWarning: null })
    show('partner')
    await click('Send email')
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith('Email sent to dispatch@rivieravtc.fr and WhatsApp to +41780000000.'),
    )
    expect(openWhatsapp).not.toHaveBeenCalled()
  })

  it('resolves a relative nameboard link to an absolute one before showing it', async () => {
    partnerDraft.mockResolvedValue({ ...DRAFT, body: 'Nameboard: /uploads/nameboards/xyz.png' })
    show('partner')
    expect(
      await screen.findByDisplayValue('Nameboard: https://cockpit.example.test/uploads/nameboards/xyz.png'),
    ).toBeInTheDocument()
  })

  it('shows nothing to send when the partner has no email on file', async () => {
    partnerDraft.mockResolvedValue({ ...DRAFT, to: null })
    show('partner')
    expect(await screen.findByText('No email address on file for this partner — nothing to send.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Send|WhatsApp/ })).not.toBeInTheDocument()
  })
})

describe('SendBookingDialog — own driver', () => {
  it('sends the job by email and opens WhatsApp', async () => {
    driverDraft.mockResolvedValue(DRIVER_DRAFT)
    show('driver', 'updated')
    expect(await screen.findByText('Send updated booking to the driver')).toBeInTheDocument()
    await click('Send email + WhatsApp')
    expect(await screen.findByText('WhatsApp opened')).toBeInTheDocument()
    expect(driverDraft).toHaveBeenCalledWith('R-1', { kind: 'updated' })
    expect(dispatchDriver).toHaveBeenCalledWith('R-1', { subject: DRIVER_DRAFT.subject, body: 'Dear Paul' })
    expect(openWhatsapp).toHaveBeenCalledWith('+33600000000', 'NEW BOOKING - R-1\n\nDear Paul')
  })

  it('can be marked as sent when the email fails', async () => {
    driverDraft.mockResolvedValue(DRIVER_DRAFT)
    dispatchDriver.mockRejectedValueOnce(new Error('SMTP down'))
    show('driver')
    await click('Send email + WhatsApp')
    await click('Mark as sent')
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    expect(dispatchDriver).toHaveBeenLastCalledWith('R-1', {})
  })
})
