import { CircleAlert, CircleCheck } from 'lucide-react'

function Row({ done, title, detail }: { done: boolean; title: string; detail: string }) {
  const Icon = done ? CircleCheck : CircleAlert
  return (
    <div className="flex items-start gap-2 rounded-md border p-3 text-sm">
      <Icon className={done ? 'text-success mt-0.5 size-4 shrink-0' : 'text-warning mt-0.5 size-4 shrink-0'} aria-hidden="true" />
      <div className="min-w-0">
        <div className="font-medium">{title}</div>
        <div className="text-muted-foreground break-words">{detail}</div>
      </div>
    </div>
  )
}

/**
 * Where the two messages stand. WhatsApp is only ever "opened": Cockpit cannot
 * see whether Enter was pressed in it.
 */
export function MessageStatus({
  email,
  name,
  phone,
  opened,
}: {
  /** The address the email went to, or null when none went out. */
  email: string | null
  name: string
  phone: string | null
  opened: boolean
}) {
  return (
    <div className="grid gap-2">
      <Row done={!!email} title={email ? 'Email sent' : 'No email sent'} detail={email ?? name} />
      {!phone ? (
        <Row done={false} title="No WhatsApp" detail={`No mobile number on file for ${name}.`} />
      ) : (
        <Row
          done={false}
          title={opened ? 'WhatsApp opened' : 'WhatsApp not opened yet'}
          detail={`${name} · ${phone}${opened ? '. Press Enter in WhatsApp to send.' : ''}`}
        />
      )}
    </div>
  )
}
