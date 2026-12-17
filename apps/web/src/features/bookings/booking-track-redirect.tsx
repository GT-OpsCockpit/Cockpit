import { useEffect, useRef, useState } from 'react'
import { Navigate, useParams } from 'react-router'
import { tripsControllerClientTrackToken } from '@cockpit/shared/api'
import { PublicPageEmpty, PublicPageShell } from '@/features/public-tracking/public-trip-ui'

/**
 * /bookings/:ref/track — where the Bookings board's ref links: fetches (or
 * creates, emailing nobody) the booking's client tracking token, then lands on
 * /track/<token>. A real link, so a new tab or a middle-click just work
 * (docs/feature-requests/ref-opens-client-tracking.md).
 */
export function BookingTrackRedirect() {
  const { ref = '' } = useParams()
  const [token, setToken] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  // Once: a second call racing the first could create a second token.
  const asked = useRef(false)

  useEffect(() => {
    if (asked.current) return
    asked.current = true
    tripsControllerClientTrackToken(ref).then(
      (res) => setToken(res.token),
      () => setFailed(true),
    )
  }, [ref])

  if (token) return <Navigate to={`/track/${token}`} replace />
  return (
    <PublicPageShell>
      <PublicPageEmpty>{failed ? `No tracking page for ${ref}.` : 'Loading…'}</PublicPageEmpty>
    </PublicPageShell>
  )
}
