import { useState } from 'react'
import type { VipCancellationEntity } from '@cockpit/shared/api'
import { toast } from 'sonner'
import { getApiErrorMessage } from '@/lib/api-error'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Spinner } from '@/components/ui/spinner'
import { Textarea } from '@/components/ui/textarea'
import { sendVipCancellation } from './vip-email-api'

export interface VipCancellationTarget {
  ref: string
  draft: VipCancellationEntity
}

/**
 * Opens once a booking is saved without the VIP Meet & Greet company that had
 * been sent the request: its cancellation, reviewed first and only sent on an
 * explicit click.
 */
export function VipCancellationDialog({ target, onClose }: { target: VipCancellationTarget | null; onClose: () => void }) {
  return (
    <Dialog open={!!target} onOpenChange={(open) => !open && discard(target, onClose)}>
      <DialogContent className="sm:max-w-2xl">
        {target && <Review key={`${target.ref}-${target.draft.providerId}`} target={target} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  )
}

function discard(target: VipCancellationTarget | null, onClose: () => void) {
  if (target) toast.warning(`No email sent: ${target.draft.to} still expects the VIP M&G service of ${target.ref}.`)
  onClose()
}

function Review({ target, onClose }: { target: VipCancellationTarget; onClose: () => void }) {
  const [subject, setSubject] = useState(target.draft.subject)
  const [body, setBody] = useState(target.draft.body)
  const [sending, setSending] = useState(false)

  const send = async () => {
    setSending(true)
    try {
      const sent = await sendVipCancellation(target.ref, { providerId: target.draft.providerId, subject, body })
      toast.success(`Cancellation sent to ${sent.to}.`)
      onClose()
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Could not send the VIP M&G cancellation.'))
    } finally {
      setSending(false)
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>VIP Meet &amp; Greet — cancellation to the provider</DialogTitle>
        <DialogDescription>The booking is saved without this service. Send the cancellation to the company.</DialogDescription>
      </DialogHeader>
      <div className="grid gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="vip-cancel-to">To</Label>
          <Input id="vip-cancel-to" readOnly value={target.draft.to} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="vip-cancel-subject">Subject</Label>
          <Input id="vip-cancel-subject" value={subject} onChange={(e) => setSubject(e.target.value)} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="vip-cancel-body">Message</Label>
          <Textarea id="vip-cancel-body" rows={14} value={body} onChange={(e) => setBody(e.target.value)} />
        </div>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => discard(target, onClose)}>
          Discard
        </Button>
        <Button type="button" onClick={() => void send()} disabled={sending}>
          {sending && <Spinner />}
          Send
        </Button>
      </DialogFooter>
    </>
  )
}
