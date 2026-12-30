import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { whatsappText } from '@cockpit/shared'
import {
  getBaseUrl,
  getTripsControllerListQueryKey,
  tripsControllerDispatchDriver,
  tripsControllerDriverEmail,
  tripsControllerSendSubcontractEmail,
  tripsControllerSubcontractEmail,
} from '@cockpit/shared/api'
import type { SubcontractEmailEntity, TripEntity, TripsControllerSubcontractEmailKind } from '@cockpit/shared/api'
import { getApiErrorMessage } from '@/lib/api-error'
import { openWhatsapp } from '@/lib/open-whatsapp'
import { queryClient } from '@/lib/query-client'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { Textarea } from '@/components/ui/textarea'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { MessageStatus } from './message-status'
import { useWhatsappEnabled } from './whatsapp-off'

// Matches subcontract-email.util.ts's nameboardLine: a relative path there.
const NAMEBOARD_PATH = /\/uploads\/nameboards\/\S+/

export interface SendBookingTarget {
  ref: string
  /** Our own driver, or the partner the booking is sub-contracted to. */
  to: 'driver' | 'partner'
  kind: TripsControllerSubcontractEmailKind
}

const TITLES = {
  driver: { assigned: 'Send to the driver', updated: 'Send updated booking to the driver', cancelled: '' },
  partner: {
    assigned: 'Notify partner',
    updated: 'Send updated booking to partner',
    cancelled: 'Cancellation notice to partner',
  },
}

/**
 * The review-then-send step of a job, to an own driver or to a partner. Nothing
 * leaves before the click: the server then sends the email for real, from
 * contact@gt-ops.club, and the dispatcher's own WhatsApp opens on the same
 * message, theirs to send (docs/feature-requests/email-and-whatsapp.md).
 */
export function SendBookingDialog({
  target,
  onOpenChange,
}: {
  target: SendBookingTarget | null
  onOpenChange: (open: boolean) => void
}) {
  const whatsappEnabled = useWhatsappEnabled()
  const [draft, setDraft] = useState<SubcontractEmailEntity | null>(null)
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const [failed, setFailed] = useState(false)
  const [opened, setOpened] = useState(false)

  useEffect(() => {
    setDraft(null)
    setSent(false)
    setFailed(false)
    setOpened(false)
    if (!target) return
    let stale = false
    const load = target.to === 'driver' ? tripsControllerDriverEmail : tripsControllerSubcontractEmail
    load(target.ref, { kind: target.kind })
      .then((loaded) => {
        if (stale) return
        setSubject(loaded.subject)
        setBody(loaded.body.replace(NAMEBOARD_PATH, (path) => `${getBaseUrl()}${path}`))
        setDraft(loaded)
      })
      .catch((error) => {
        if (stale) return
        toast.warning(getApiErrorMessage(error, 'Could not prepare the message.'))
        onOpenChange(false)
      })
    return () => {
      stale = true
    }
    // Re-run only when the target itself changes — not on every re-render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target?.ref, target?.kind, target?.to])

  const toDriver = target?.to === 'driver'
  const email = draft?.to ?? null
  const whatsapp = draft?.whatsapp ?? null
  // A partner is always emailed; a driver without an address can still be sent the job.
  const sendable = !!draft && (toDriver || !!email)

  const openIt = () => {
    if (!whatsapp) return
    openWhatsapp(whatsapp.phone, whatsappText(subject, body, whatsapp.linksText))
    setOpened(true)
  }

  const send = async () => {
    if (!target) return
    setSending(true)
    try {
      if (toDriver) {
        await tripsControllerDispatchDriver(target.ref, { subject, body })
        if (!whatsapp) toast.success(`Booking ${target.ref} ${email ? `sent to ${email}` : 'marked as sent'}.`)
      } else {
        const result = await tripsControllerSendSubcontractEmail(target.ref, { kind: target.kind, subject, body })
        if (!whatsapp) toast.success(`Email sent to ${email}${result.whatsappTo ? ` and WhatsApp to ${result.whatsappTo}` : ''}.`)
        if (result.whatsappWarning) toast.warning(`Email sent, but ${result.whatsappWarning}.`)
      }
      void queryClient.invalidateQueries({ queryKey: getTripsControllerListQueryKey() })
      if (whatsapp) {
        setSent(true)
        openIt()
      } else {
        onOpenChange(false)
      }
    } catch (error) {
      setFailed(true)
      toast.error(getApiErrorMessage(error, 'Could not send the email.'))
    } finally {
      setSending(false)
    }
  }

  const markSent = async () => {
    if (!target) return
    try {
      await tripsControllerDispatchDriver(target.ref, {})
      void queryClient.invalidateQueries({ queryKey: getTripsControllerListQueryKey() })
      toast.success(`Booking ${target.ref} marked as sent.`)
      onOpenChange(false)
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Error sending to the driver.'))
    }
  }

  // Closing without sending (Discard, the cross, Escape) saves nothing more and sends
  // nothing: the booking stays as saved, still waiting to be sent.
  const close = () => {
    const waiting = target?.kind === 'updated' && !toDriver ? 'Updated - Send ?' : 'Send ?'
    if (!sent && target?.kind !== 'cancelled') toast.info(`Booking saved. No email sent: it stays on "${waiting}" until you send it.`)
    onOpenChange(false)
  }

  const who = toDriver ? 'driver' : 'partner'
  const note = whatsapp
    ? whatsapp.linksText && 'The links are added to both messages. WhatsApp goes without the partner rate.'
    : whatsappEnabled
      ? `Sent by ${email ? 'email, and by WhatsApp too' : 'WhatsApp'} when there is a number on file.`
      : `No mobile number on file for this ${who}: ${email ? 'email only' : 'nothing will reach them'}.`
  const sendLabel = whatsapp
    ? email
      ? 'Send email + WhatsApp'
      : 'Open WhatsApp'
    : email
      ? 'Send email'
      : whatsappEnabled
        ? 'Send'
        : 'Mark as sent'

  return (
    <Dialog open={!!target} onOpenChange={(open) => !open && close()}>
      <DialogContent
        className="max-h-[90vh] overflow-y-auto sm:max-w-2xl"
        // Coming back from WhatsApp, the first click often lands beside the window.
        onInteractOutside={(event) => sent && event.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>{sent ? `Booking ${target?.ref} sent` : target && TITLES[target.to][target.kind]}</DialogTitle>
        </DialogHeader>
        {!draft ? (
          <div className="flex items-center justify-center py-8">
            <Spinner />
          </div>
        ) : !sendable ? (
          <p className="text-muted-foreground text-sm">No email address on file for this partner — nothing to send.</p>
        ) : sent && whatsapp ? (
          <MessageStatus email={email} name={whatsapp.name} phone={whatsapp.phone} opened={opened} />
        ) : (
          <div className="grid gap-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="send-email">Email</Label>
                <Input id="send-email" readOnly value={email ?? '—'} />
              </div>
              {!whatsappEnabled && (
                <div className="grid gap-1.5">
                  <Label htmlFor="send-whatsapp">WhatsApp</Label>
                  <Input id="send-whatsapp" readOnly value={whatsapp ? `${whatsapp.name} · ${whatsapp.phone}` : '—'} />
                </div>
              )}
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="send-subject">Subject</Label>
              <Input id="send-subject" value={subject} onChange={(e) => setSubject(e.target.value)} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="send-message">Message</Label>
              <Textarea id="send-message" rows={12} value={body} onChange={(e) => setBody(e.target.value)} />
              {note && <p className="text-muted-foreground text-xs">{note}</p>}
            </div>
            {failed && (
              <p role="alert" className="text-destructive text-sm">
                {opened
                  ? 'The email did not go out. WhatsApp opened: press Enter in it to send.'
                  : 'The email did not go out.'}
              </p>
            )}
          </div>
        )}
        <DialogFooter>
          {sent ? (
            <>
              <Button type="button" variant="outline" onClick={openIt}>
                Open WhatsApp again
              </Button>
              <Button type="button" onClick={close}>
                Done
              </Button>
            </>
          ) : (
            <>
              <Button type="button" variant="outline" onClick={close}>
                {sendable ? 'Discard' : 'Close'}
              </Button>
              {failed && whatsapp && email && (
                <Button type="button" variant="outline" onClick={openIt}>
                  Open WhatsApp
                </Button>
              )}
              {failed && toDriver && (
                <Button type="button" variant="outline" onClick={() => void markSent()}>
                  Mark as sent
                </Button>
              )}
              {sendable && (
                <Button type="button" onClick={() => void send()} disabled={sending}>
                  {sending && <Spinner />}
                  {sendLabel}
                </Button>
              )}
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** The Send button of a booking row: the same review, for whoever has the job. */
export function DispatchDialog({ trip, onOpenChange }: { trip: TripEntity | null; onOpenChange: (open: boolean) => void }) {
  return (
    <SendBookingDialog
      target={
        trip && {
          ref: trip.ref,
          to: trip.driver ? 'driver' : 'partner',
          kind: trip.partnerUpdatePending ? 'updated' : 'assigned',
        }
      }
      onOpenChange={onOpenChange}
    />
  )
}
