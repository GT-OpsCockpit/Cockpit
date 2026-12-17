import { DateTime } from 'luxon';

/**
 * The ETA the client is shown in their email and on their tracking page
 * (docs/feature-requests/client-eta.md): the trip's estimated end in local
 * time, and the client's own time in brackets when their clock differs.
 */
export interface ClientEta {
  label: string;
  value: string;
}

interface TripForClientEta {
  estimatedEndAt: Date | null;
  timezone: string | null;
  service: string;
}

/** "America/New_York" → "New York". */
function zoneCity(zone: string): string {
  return (zone.split('/').pop() ?? zone).replace(/_/g, ' ');
}

export function clientEta(
  trip: TripForClientEta,
  clientZone: string | null,
): ClientEta | null {
  if (!trip.estimatedEndAt) return null;
  const local = DateTime.fromJSDate(trip.estimatedEndAt, {
    zone: trip.timezone ?? 'UTC',
  });
  let value = `${local.toFormat('HH:mm')} local time`;
  const theirs = clientZone ? local.setZone(clientZone) : null;
  if (
    theirs?.isValid &&
    theirs.toFormat('HH:mm dd/MM') !== local.toFormat('HH:mm dd/MM')
  ) {
    const day =
      theirs.toFormat('dd/MM') === local.toFormat('dd/MM')
        ? ''
        : ` ${theirs.toFormat('dd/MM')}`;
    value += ` (${theirs.toFormat('HH:mm')}${day} ${zoneCity(clientZone!)} time)`;
  }
  return {
    // A disposal has no destination: its estimate is when the hours run out.
    label:
      trip.service === 'ASD' ? 'End of service (est.)' : 'ETA at destination',
    value,
  };
}

/**
 * The client's time zone, from what their account already holds: the city's
 * when it can be found (New York vs Los Angeles), else the country's default.
 * Null with no country: the ETA then shows the local time alone.
 */
export async function resolveClientTimezone(
  client: { city: string | null; countryCode: string | null },
  deps: {
    cityZone: (city: string, countryCode: string) => Promise<string | null>;
    countryZone: (countryCode: string) => Promise<string | null>;
  },
): Promise<string | null> {
  const country = client.countryCode?.trim();
  if (!country) return null;
  const city = client.city?.trim();
  const fromCity = city ? await deps.cityZone(city, country) : null;
  return fromCity ?? (await deps.countryZone(country));
}
