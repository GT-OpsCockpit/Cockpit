import { useEffect, useState } from 'react'
import { Paperclip } from 'lucide-react'
import { toast } from 'sonner'
import { getApiErrorMessage } from '@/lib/api-error'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { Textarea } from '@/components/ui/textarea'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { getVipEmail, sendVipEmail } from './vip-email-api'

/**
 * Opens once a booking is created with a VIP Meet & Greet service, or saved
 * with one added or moved to another company: the
 * request to the provider — service date and time, flight, lead passenger,
 * people, bags — with the welcome board attached. Like the partner email it is
 * reviewed first and only sent on an explicit click.
 */
export function VipEmailDialog({
  tripRef,
  onOpenChange,
}: {
  /** The booking's ref — null closes the dialog. */
  tripRef: string | null
  onOpenChange: (open: boolean) => void
}) {
  const [loading, setLoading] = useState(false)
  const [sending, setSending] = useState(false)
  const [to, setTo] = useState('')
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [attachmentName, setAttachmentName] = useState<string | null>(null)

  useEffect(() => {
    if (!tripRef) return
    setLoading(true)
    getVipEmail(tripRef)
      .then((draft) => {
        setTo(draft.to)
        setSubject(draft.subject)
        setBody(draft.body)
        setAttachmentName(draft.attachmentName)
      })
      .catch((error) => {
        toast.warning(getApiErrorMessage(error, 'Could not prepare the VIP M&G email.'))
        onOpenChange(false)
      })
      .finally(() => setLoading(false))
    // Only when the booking changes — not on every re-render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripRef])

  const send = async () => {
    if (!tripRef) return
    setSending(true)
    try {
      const sent = await sendVipEmail(tripRef, { subject, body })
      toast.success(`Email sent to ${sent.to}${sent.attached ? ' with the welcome board' : ''}.`)
      onOpenChange(false)
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Could not send the VIP M&G email.'))
    } finally {
      setSending(false)
    }
  }

  const discard = () => {
    toast.info('Booking saved. No email sent to the VIP M&G company.')
    onOpenChange(false)
  }

  return (
    <Dialog open={!!tripRef} onOpenChange={(open) => !open && discard()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>VIP Meet &amp; Greet — email to the provider</DialogTitle>
        </DialogHeader>
        {loading ? (
          <div className="flex items-center justify-center py-8">
            <Spinner />
          </div>
        ) : (
          <div className="grid gap-3">
            <div className="grid gap-1.5">
              <Label>To</Label>
              <Input readOnly value={to} />
            </div>
            <div className="grid gap-1.5">
              <Label>Subject</Label>
              <Input value={subject} onChange={(e) => setSubject(e.target.value)} />
            </div>
            <div className="grid gap-1.5">
              <Label>Message</Label>
              <Textarea rows={14} value={body} onChange={(e) => setBody(e.target.value)} />
            </div>
            <p className="text-muted-foreground flex items-center gap-1.5 text-sm">
              <Paperclip className="size-4" aria-hidden="true" />
              {attachmentName ? `Welcome board attached: ${attachmentName}` : 'No welcome board on this booking: nothing attached.'}
            </p>
          </div>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={discard}>
            Discard
          </Button>
          <Button type="button" onClick={send} disabled={loading || sending || !to}>
            {sending && <Spinner />}
            Send
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
