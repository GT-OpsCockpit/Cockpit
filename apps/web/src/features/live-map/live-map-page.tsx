import { DateTime } from 'luxon'
import { Link } from 'react-router'
import { useLiveMapControllerList } from '@cockpit/shared/api'
import { PageTitle } from '@/components/layout/page-title'
import { cn } from '@/lib/utils'
import { STEP_LABELS } from '@/features/bookings/trip-status'
import { liveStatus, type LiveTone } from './live-state'
import { PositionsMap } from './positions-map'

const REFRESH_MS = 30_000

const TONE_CLASS: Record<LiveTone, string> = {
  ok: 'text-muted-foreground',
  muted: 'text-muted-foreground',
  warn: 'font-semibold text-orange-800',
  alert: 'font-semibold text-red-700',
}
const CARD_CLASS: Record<LiveTone, string> = {
  ok: '',
  muted: '',
  warn: 'border-orange-400 bg-orange-50',
  alert: 'border-red-500 bg-red-50',
}

/** Drivers on a mission and where they are — docs/feature-requests/driver-gps-tracking.md. */
export function LiveMapPage() {
  const { data: entries = [], isLoading } = useLiveMapControllerList({ query: { refetchInterval: REFRESH_MS } })
  const now = new Date()
  const rows = entries.map((entry) => ({ entry, status: liveStatus(entry, now) }))

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <PageTitle />
        <p className="text-muted-foreground text-sm">
          Drivers on a mission: confirmed, from 2 h before pickup until completed · refreshed every 30 s
        </p>
      </div>
      <div className="flex flex-wrap gap-4">
        <div className="h-[600px] min-w-0 flex-[999_1_480px]">
          <PositionsMap
            points={rows.flatMap(({ entry, status }) =>
              entry.position
                ? [
                    {
                      id: entry.ref,
                      lat: entry.position.lat,
                      lng: entry.position.lng,
                      label: `${entry.driverName} · ${entry.ref}`,
                      tone: status.tone,
                    },
                  ]
                : [],
            )}
          />
        </div>
        <section aria-label="Drivers on a mission" className="bg-card flex min-w-0 flex-[1_1_300px] flex-col gap-3 rounded-lg border p-4">
          <h2 className="text-sm font-semibold">On a mission ({entries.length})</h2>
          {!isLoading && entries.length === 0 && (
            <p className="text-muted-foreground text-sm">No driver on a mission right now.</p>
          )}
          <ul className="flex flex-col gap-3">
            {rows.map(({ entry, status }) => (
              <li key={entry.ref} className={cn('flex flex-col gap-1 rounded-md border p-3', CARD_CLASS[status.tone])}>
                <div className="flex items-start justify-between gap-2">
                  <strong className="text-sm">{entry.driverName}</strong>
                  {entry.step && (
                    <span className="bg-accent rounded-full px-2 py-0.5 text-xs">{STEP_LABELS[entry.step]}</span>
                  )}
                </div>
                <div className="text-muted-foreground text-sm">
                  <Link to={`/bookings/${entry.ref}`} className="underline-offset-2 hover:underline">
                    {entry.ref}
                  </Link>{' '}
                  · pickup {DateTime.fromISO(entry.pickupAt, { zone: entry.timezone ?? 'utc' }).toFormat('HH:mm')} LT ·{' '}
                  {entry.pickupLocation}
                </div>
                <div className={cn('text-xs', TONE_CLASS[status.tone])}>{status.text}</div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  )
}
