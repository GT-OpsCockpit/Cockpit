import { useState } from 'react'
import type { CancelNoticeEntity } from '@cockpit/shared/api'
import { openWhatsapp } from '@/lib/open-whatsapp'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { MessageStatus } from './message-status'

export interface CancelNoticeTarget {
  title: string
  notice: CancelNoticeEntity
}

/** The window after a job changed hands. */
export function lostJob(ref: string, notice: CancelNoticeEntity | null | undefined): CancelNoticeTarget | null {
  return notice ? { title: `${notice.name} no longer has booking ${ref}`, notice } : null
}

/**
 * After a cancellation, or a job given to someone else: the server has already
 * emailed whoever had it, this offers the WhatsApp (docs/feature-requests/email-and-whatsapp.md).
 */
export function CancelNoticeDialog({ target, onClose }: { target: CancelNoticeTarget | null; onClose: () => void }) {
  const [opened, setOpened] = useState(false)
  const close = () => {
    setOpened(false)
    onClose()
  }
  if (!target) return null
  const { name, email, phone, text } = target.notice
  return (
    <Dialog open onOpenChange={(open) => !open && close()}>
      <DialogContent
        // Coming back from WhatsApp, the first click often lands beside the window.
        onInteractOutside={(event) => event.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>{target.title}</DialogTitle>
          <DialogDescription>{email ? 'Let them know on WhatsApp too.' : 'The email did not reach them: let them know yourself.'}</DialogDescription>
        </DialogHeader>
        <MessageStatus email={email} name={name} phone={phone} opened={opened} />
        <DialogFooter>
          {phone && (
            <Button
              type="button"
              variant={opened ? 'outline' : 'default'}
              onClick={() => {
                openWhatsapp(phone, text)
                setOpened(true)
              }}
            >
              {opened ? 'Open WhatsApp again' : 'Open WhatsApp'}
            </Button>
          )}
          <Button type="button" variant={opened || !phone ? 'default' : 'outline'} onClick={close}>
            {opened || !phone ? 'Done' : 'Skip'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
