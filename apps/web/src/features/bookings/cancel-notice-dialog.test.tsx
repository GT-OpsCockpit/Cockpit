import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

const openWhatsapp = vi.fn()
vi.mock('@/lib/open-whatsapp', () => ({ openWhatsapp }))

const { CancelNoticeDialog, lostJob } = await import('./cancel-notice-dialog')

afterEach(() => {
  cleanup()
  openWhatsapp.mockClear()
})

const notice = { name: 'Marc Keller', email: 'marc@example.com', phone: '+41780000000', text: 'CANCELED BOOKING - R-1' }

it('offers the WhatsApp once the email is out, and stays until Done', () => {
  const onClose = vi.fn()
  render(<CancelNoticeDialog target={lostJob('R-1', notice)} onClose={onClose} />)
  expect(screen.getByText('Marc Keller no longer has booking R-1')).toBeInTheDocument()
  expect(screen.getByText('Email sent')).toBeInTheDocument()
  expect(screen.getByText('WhatsApp not opened yet')).toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: 'Open WhatsApp' }))
  expect(openWhatsapp).toHaveBeenCalledWith('+41780000000', 'CANCELED BOOKING - R-1')
  expect(screen.getByText('WhatsApp opened')).toBeInTheDocument()
  expect(onClose).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Done' }))
  expect(onClose).toHaveBeenCalledOnce()
})

it('says when the email did not go, or there is no mobile', () => {
  render(<CancelNoticeDialog target={lostJob('R-1', { ...notice, email: null, phone: null })} onClose={() => {}} />)
  expect(screen.getByText('No email sent')).toBeInTheDocument()
  expect(screen.getByText('No mobile number on file for Marc Keller.')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /WhatsApp/ })).not.toBeInTheDocument()
})

it('shows nothing when nobody lost the job', () => {
  expect(lostJob('R-1', null)).toBeNull()
})
