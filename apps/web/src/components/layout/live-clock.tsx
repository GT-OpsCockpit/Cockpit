import { useEffect, useState } from 'react'
import { DateTime } from 'luxon'

/**
 * Ticks on its own `setInterval` so a re-render every second never touches
 * the rest of the topbar (and vice versa — nav/menu state changes don't
 * restart this timer).
 *
 * Under the user's name, with the date (docs/feature-requests/quote-page.md).
 *
 * Always shows Paris time — the ops team runs on it regardless of
 * where an individual viewer happens to be — and, only when the browser's
 * own time zone shows a different time than Paris (someone travelling, or a
 * subcontractor abroad), a line with their local time above it.
 *
 * The zone abbreviation is pinned to en-GB rather than the browser locale:
 * `offsetNameShort` is locale-derived, and a French browser renders Paris as
 * "UTC+2" (German as "MESZ") where en-GB gives the "CEST" everyone here reads
 * — and the rest of this UI is in English anyway.
 */
export function LiveClock() {
  const [now, setNow] = useState(() => DateTime.local())

  useEffect(() => {
    const id = setInterval(() => setNow(DateTime.local()), 1000)
    return () => clearInterval(id)
  }, [])

  const paris = now.setZone('Europe/Paris').setLocale('en-GB')
  const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  // Read from that same zone, so the time shown and the city beside it can't disagree.
  const local = now.setZone(localZone).setLocale('en-GB')
  // A zone that keeps Paris time right now (Rome, Berlin…) has nothing to add
  // under the Paris line: two identical clocks would only be noise.
  const isParisZone = local.offset === paris.offset
  // "Europe/Berlin" -> "Berlin" — good enough for a small hint label; falls
  // back to the raw IANA name for zones without a "/" (e.g. "UTC").
  const localCity = localZone.split('/').at(-1)?.replace(/_/g, ' ') ?? localZone

  return (
    <div className="text-muted-foreground flex flex-col items-end text-[9.5px] leading-tight whitespace-nowrap tabular-nums max-md:leading-none">
      {!isParisZone && <ClockLine at={local} city={localCity} />}
      <ClockLine at={paris} city="Paris" cityOnPhone={!isParisZone} />
    </div>
  )
}

/** "Tue 22 Dec 2026 · 23:05 CET · Paris" — a phone drops the year and the zone, and the city when there is a single line. */
function ClockLine({ at, city, cityOnPhone = true }: { at: DateTime; city: string; cityOnPhone?: boolean }) {
  return (
    <span data-testid="clock-line">
      {at.toFormat('ccc d LLL')}
      <span className="max-md:hidden"> {at.toFormat('yyyy')}</span> · {at.toFormat('HH:mm')}
      <span className="max-md:hidden"> {at.offsetNameShort}</span>
      <span className={cityOnPhone ? undefined : 'max-md:hidden'}> · {city}</span>
    </span>
  )
}
