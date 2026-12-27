import type { LiveMapEntryEntity } from '@cockpit/shared/api'

export type LiveTone = 'ok' | 'warn' | 'alert' | 'muted'

function age(at: string, now: Date): string {
  const minutes = Math.floor((now.getTime() - new Date(at).getTime()) / 60_000)
  if (minutes < 1) return 'less than a minute'
  if (minutes < 60) return `${minutes} min`
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`
}

/**
 * The line under a driver on the Live map, from the state the API computed
 * (docs/feature-requests/driver-gps-tracking.md): orange after 10 min without
 * a position, red when location is off, grey for the partner tracking link.
 */
export function liveStatus(entry: LiveMapEntryEntity, now: Date): { text: string; tone: LiveTone } {
  const { position } = entry
  switch (entry.state) {
    case 'OFF':
      return { text: 'Location turned off on the phone · call the driver', tone: 'alert' }
    case 'STALE':
      return {
        text: position
          ? `No position for ${age(position.at, now)} · check with the driver`
          : 'No position since the mission started · check with the driver',
        tone: 'warn',
      }
    case 'LINK':
      return {
        text: position ? `Last position ${age(position.at, now)} ago · tracking link` : 'No position yet · tracking link',
        tone: 'muted',
      }
    default:
      return { text: position ? `Position ${age(position.at, now)} ago` : 'No position yet', tone: 'ok' }
  }
}
