import 'leaflet/dist/leaflet.css'
import type { LatLngBoundsExpression, LatLngTuple } from 'leaflet'
import { CircleMarker, MapContainer, Polyline, TileLayer, Tooltip } from 'react-leaflet'
import { cn } from '@/lib/utils'
import type { LiveTone } from './live-state'

export interface MapPoint {
  id: string
  lat: number
  lng: number
  label: string
  tone: LiveTone
}

// Cockpit's gold for normal points, orange/red for the Live map alerts, grey for the partner link.
const TONE_COLOR: Record<LiveTone, string> = {
  ok: '#c4a14c',
  warn: '#c26a00',
  alert: '#b3261e',
  muted: '#7b7b89',
}

// Where dispatch works, when there is nothing to show yet.
const RIVIERA: LatLngTuple = [43.7, 7.25]

/**
 * An OpenStreetMap map with labelled points and, optionally, a trail —
 * for the Live map and a booking's trail (docs/feature-requests/driver-gps-tracking.md).
 */
export function PositionsMap({
  points,
  trail = [],
  className,
}: {
  points: MapPoint[]
  trail?: LatLngTuple[]
  className?: string
}) {
  const all: LatLngTuple[] = [...points.map((p): LatLngTuple => [p.lat, p.lng]), ...trail]
  const bounds: LatLngBoundsExpression | undefined = all.length > 1 ? all : undefined
  return (
    <MapContainer
      key={all.length === 0 ? 'empty' : 'located'}
      className={cn('z-0 h-full min-h-80 w-full rounded-lg border', className)}
      bounds={bounds}
      boundsOptions={{ padding: [40, 40], maxZoom: 15 }}
      center={bounds ? undefined : (all[0] ?? RIVIERA)}
      zoom={bounds ? undefined : all.length ? 14 : 10}
      scrollWheelZoom
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {trail.length > 1 && <Polyline positions={trail} pathOptions={{ color: '#c4a14c', weight: 4 }} />}
      {points.map((p) => (
        <CircleMarker
          key={p.id}
          center={[p.lat, p.lng]}
          radius={9}
          pathOptions={{ color: '#2b2618', weight: 2, fillColor: TONE_COLOR[p.tone], fillOpacity: 1 }}
        >
          <Tooltip direction="top" offset={[0, -8]} permanent>
            {p.label}
          </Tooltip>
        </CircleMarker>
      ))}
    </MapContainer>
  )
}
