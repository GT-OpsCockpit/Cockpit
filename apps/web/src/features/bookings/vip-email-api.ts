import { fetcher } from '@cockpit/shared/api'

/**
 * The request to a booking's VIP Meet & Greet company: the draft to review, then
 * the send. Written by hand like the other VIP M&G calls.
 */
export interface VipEmailDraft {
  to: string
  subject: string
  body: string
  /** The welcome board that goes with the email, or null when there is none. */
  attachmentName: string | null
}

export const getVipEmail = (ref: string) =>
  fetcher<VipEmailDraft>(`/api/trips/${encodeURIComponent(ref)}/vip-email`, { method: 'GET' })

/** Tells a company the booking no longer uses that its service is cancelled. */
export const sendVipCancellation = (ref: string, data: { providerId: string; subject: string; body: string }) =>
  fetcher<{ ok: true; to: string }>(`/api/trips/${encodeURIComponent(ref)}/vip-cancellation`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })

export const sendVipEmail = (ref: string, data: { subject: string; body: string }) =>
  fetcher<{ ok: true; to: string; attached: boolean }>(`/api/trips/${encodeURIComponent(ref)}/vip-email`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
