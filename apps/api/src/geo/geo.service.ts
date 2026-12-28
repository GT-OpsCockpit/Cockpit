import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import tzlookup from 'tz-lookup';
import { PrismaService } from '../prisma/prisma.service';
import { EnvironmentVariables } from '../config/env.validation';
import { AIRPORT_FBO_DIRECTORY } from '../common/constants/airport-fbo';
import { airportForCode, airportNear } from '@cockpit/shared';
import { normalizeSearch } from '../common/utils/normalize-search';
import {
  simplifyAddress,
  isAirportResult,
  isTrainStationResult,
  extractIata,
  extractPlaceId,
  NominatimResult,
} from './nominatim.util';
import {
  GOOGLE_PLACE_FIELD_MASK,
  GooglePlace,
  googlePlaceToResult,
} from './google-places.util';
import { FlightCheckDto } from './dto/flight-check.dto';
import {
  GeocodeTzEntity,
  GeocodeSearchResponseEntity,
  FboLookupEntity,
  FlightCheckResponseEntity,
  PocSearchResponseEntity,
  FxRateEntity,
} from './dto/geo-response.entity';

const NOMINATIM_SEARCH_URL = 'https://nominatim.openstreetmap.org/search';
const GOOGLE_PLACES_SEARCH_URL =
  'https://places.googleapis.com/v1/places:searchText';
const FX_API_URL = 'https://open.er-api.com/v6/latest/EUR';
const GOOGLE_ROUTES_URL =
  'https://routes.googleapis.com/directions/v2:computeRoutes';
// The booking save waits for this answer: past a few seconds the trip is
// saved without an estimate rather than held.
const GOOGLE_ROUTES_TIMEOUT_MS = 4_000;
const FLIGHT_NUMBER_PATTERN = /^([A-Z]{2,3})\s?(\d{1,4}[A-Z]?)$/;
const FLIGHT_TOLERANCE_MS = 90 * 60 * 1000;

/**
 * The IATA code of a result: the one it carries (typed by the dispatcher, or
 * on OpenStreetMap), else that of the listed airport it stands in.
 */
function iataOf(r: NominatimResult): string | null {
  const code = extractIata(r);
  if (code || !isAirportResult(r)) return code;
  return airportNear(parseFloat(r.lat), parseFloat(r.lon))?.iata ?? null;
}

@Injectable()
export class GeoService {
  private readonly logger = new Logger(GeoService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<EnvironmentVariables, true>,
  ) {}

  /**
   * Driving time in minutes between two addresses, for a departure at
   * `departAt` — Google's traffic-aware estimate (typical traffic for that
   * day and hour) when the departure is ahead, current traffic otherwise.
   * Null when no Google key is set or Google can't route it: the trip then
   * simply shows no estimated end.
   */
  async travelMinutes(
    from: string,
    to: string,
    departAt: Date,
  ): Promise<number | null> {
    const apiKey = this.config.get('GOOGLE_MAPS_API_KEY', { infer: true });
    if (!apiKey || !from.trim() || !to.trim()) return null;
    try {
      const res = await fetch(GOOGLE_ROUTES_URL, {
        method: 'POST',
        signal: AbortSignal.timeout(GOOGLE_ROUTES_TIMEOUT_MS),
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask': 'routes.duration',
        },
        body: JSON.stringify({
          origin: { address: from },
          destination: { address: to },
          travelMode: 'DRIVE',
          routingPreference: 'TRAFFIC_AWARE',
          // Google refuses a departure in the past.
          ...(departAt.getTime() > Date.now()
            ? { departureTime: departAt.toISOString() }
            : {}),
        }),
      });
      if (!res.ok) throw new Error(`google_routes_http_${res.status}`);
      const body = (await res.json()) as { routes?: { duration?: string }[] };
      const seconds = Number(body.routes?.[0]?.duration?.replace(/s$/, ''));
      return Number.isFinite(seconds) && seconds > 0 ? seconds / 60 : null;
    } catch (err) {
      this.logger.warn(
        `[routes] no driving time for "${from}" → "${to}": ${(err as Error).message}`,
      );
      return null;
    }
  }

  private get userAgent(): string {
    return this.config.get('NOMINATIM_USER_AGENT', { infer: true });
  }

  private async nominatimSearch(
    q: string,
    limit: number,
  ): Promise<NominatimResult[]> {
    const url = `${NOMINATIM_SEARCH_URL}?format=json&addressdetails=1&extratags=1&limit=${limit}&q=${encodeURIComponent(q)}`;
    const res = await fetch(url, { headers: { 'User-Agent': this.userAgent } });
    if (!res.ok) throw new Error(`nominatim_http_${res.status}`);
    return res.json() as Promise<NominatimResult[]>;
  }

  /**
   * Google Places text search, adapted to the Nominatim result shape. Google
   * finds businesses and landmarks ("Maserati Cannes") that OpenStreetMap
   * mostly doesn't, but gives no IATA code, so airports borrow it from a
   * best-effort Nominatim lookup of their name (iataOf covers the rest).
   */
  private async googleSearch(
    q: string,
    limit: number,
    apiKey: string,
  ): Promise<NominatimResult[]> {
    const res = await fetch(GOOGLE_PLACES_SEARCH_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': GOOGLE_PLACE_FIELD_MASK,
      },
      body: JSON.stringify({
        textQuery: q,
        languageCode: 'en',
        maxResultCount: Math.min(Math.max(limit, 1), 20),
      }),
    });
    if (!res.ok) throw new Error(`google_http_${res.status}`);
    const body = (await res.json()) as { places?: GooglePlace[] };
    const results = (body.places ?? [])
      .map(googlePlaceToResult)
      .filter((r): r is NominatimResult => r !== null);
    await Promise.all(
      results
        .filter((r) => r.class === 'aeroway')
        .map(async (r) => {
          try {
            const [osm] = await this.nominatimSearch(
              r.address?.aeroway ?? r.display_name,
              1,
            );
            if (osm?.extratags) r.extratags = osm.extratags;
          } catch {
            // best effort: the airport is still found, just without its IATA code
          }
        }),
    );
    return results;
  }

  /**
   * Typing an airport's IATA code ("LBG") means that airport: the code is
   * searched as the airport's name, and the airport comes out first, tagged
   * with the code it was asked for. Anything else is searched as typed.
   */
  private async placeSearch(
    q: string,
    limit: number,
  ): Promise<NominatimResult[]> {
    const airport = airportForCode(q);
    if (!airport) return this.rawPlaceSearch(q, limit);
    const results = await this.rawPlaceSearch(
      airport.query,
      Math.max(limit, 3),
    );
    const first = results.find((r) => isAirportResult(r));
    if (!first) return results.slice(0, limit);
    first.extratags = { ...first.extratags, iata: airport.iata };
    return [first, ...results.filter((r) => r !== first)].slice(0, limit);
  }

  /** Google when GOOGLE_MAPS_API_KEY is set (and answering), OpenStreetMap otherwise. */
  private async rawPlaceSearch(
    q: string,
    limit: number,
  ): Promise<NominatimResult[]> {
    const apiKey = this.config.get('GOOGLE_MAPS_API_KEY', { infer: true });
    if (apiKey) {
      try {
        const results = await this.googleSearch(q, limit, apiKey);
        if (results.length > 0) return results;
      } catch (err) {
        this.logger.warn(
          `[places] Google failed, falling back to OpenStreetMap: ${(err as Error).message}`,
        );
      }
    }
    return this.nominatimSearch(q, limit);
  }

  async geocodeTz(q: string): Promise<GeocodeTzEntity> {
    if (!q.trim())
      throw new BadRequestException('Missing q parameter (address).');
    let results: NominatimResult[];
    try {
      results = await this.placeSearch(q.trim(), 1);
    } catch (err) {
      this.logger.warn(`[geocode-tz] failed: ${(err as Error).message}`);
      throw new BadGatewayException(
        "Geocoding unavailable at the moment, using the selected country's timezone instead.",
      );
    }
    const r0 = results[0];
    if (!r0) {
      throw new NotFoundException(
        "Address not found, using the selected country's timezone instead.",
      );
    }
    const lat = parseFloat(r0.lat);
    const lon = parseFloat(r0.lon);
    return {
      tz: tzlookup(lat, lon),
      lat,
      lon,
      displayName: simplifyAddress(r0),
      fullAddress: r0.display_name || null,
      placeId: extractPlaceId(r0),
      countryCode: r0.address?.country_code?.toUpperCase() ?? null,
      postalCode: r0.address?.postcode ?? null,
      isAirport: isAirportResult(r0),
      isTrainStation: isTrainStationResult(r0),
      iata: iataOf(r0),
    };
  }

  async geocodeSearch(
    q: string,
    limit: number,
  ): Promise<GeocodeSearchResponseEntity> {
    if (q.trim().length < 2) return { results: [] };
    try {
      const results = await this.placeSearch(q.trim(), Math.min(limit || 5, 8));
      const mapped = results
        .map((r) => {
          let tz: string | null;
          try {
            tz = tzlookup(parseFloat(r.lat), parseFloat(r.lon));
          } catch {
            tz = null;
          }
          return {
            displayName: simplifyAddress(r),
            fullAddress: r.display_name || null,
            placeId: extractPlaceId(r),
            lat: parseFloat(r.lat),
            lon: parseFloat(r.lon),
            tz,
            countryCode: r.address?.country_code?.toUpperCase() ?? null,
            postalCode: r.address?.postcode ?? null,
            isAirport: isAirportResult(r),
            isTrainStation: isTrainStationResult(r),
            iata: iataOf(r),
          };
        })
        .filter((r) => r.tz);
      // A single real-world place — a big station, an airport — often comes
      // back from Nominatim as several separate hits that all simplify down
      // to the exact same displayName (an entrance, a platform, the nearby
      // bike parking, a bus stop sharing the station's name…). Only some of
      // those carry the railway/aeroway tag, so picking whichever happened
      // to be selected by name risked landing on an untagged one — e.g.
      // "Gare du Nord, Paris, France" resolving to its bicycle parking
      // (class: amenity) instead of the station entrance (class: railway)
      // that shares the identical simplified name. Deduping by displayName
      // and keeping the classified hit when one exists makes the dropdown
      // show one, unambiguous "Gare du Nord" — the one that is a station.
      const byDisplayName = new Map<string, (typeof mapped)[number]>();
      for (const r of mapped) {
        const existing = byDisplayName.get(r.displayName);
        if (
          !existing ||
          ((r.isAirport || r.isTrainStation) &&
            !(existing.isAirport || existing.isTrainStation))
        ) {
          byDisplayName.set(r.displayName, r);
        }
      }
      return { results: [...byDisplayName.values()] };
    } catch (err) {
      this.logger.warn(`[geocode-search] failed: ${(err as Error).message}`);
      throw new BadGatewayException(
        'Address search unavailable at the moment.',
      );
    }
  }

  fboLookup(q: string): FboLookupEntity {
    // Matched word by word, not as a raw substring: the legacy's
    // `norm.includes(m)` (server.js:1553) found "nce" inside "France" and so
    // pre-filled the Nice handling agent on every French airport — a CDG
    // pickup came back with a Nice address. Splitting on anything that isn't
    // a letter or a digit keeps "Cannes-Mandelieu" and "Genève" matching.
    const words = new Set(
      q
        .toLowerCase()
        .split(/[^\p{L}\p{N}]+/u)
        .filter(Boolean),
    );
    const entry = AIRPORT_FBO_DIRECTORY.find((e) =>
      e.match.some((m) => words.has(m)),
    );
    return {
      found: !!entry,
      name: entry?.name ?? null,
      fbo: entry?.fbo ?? null,
    };
  }

  async flightCheck(dto: FlightCheckDto): Promise<FlightCheckResponseEntity> {
    const match = dto.flightNumber
      .trim()
      .toUpperCase()
      .match(FLIGHT_NUMBER_PATTERN);
    if (!match)
      throw new BadRequestException(
        'Invalid flight number format (e.g. AF1234)',
      );
    const [, carrier, number] = match;

    const appId = this.config.get('FLIGHTSTATS_APP_ID', { infer: true });
    const appKey = this.config.get('FLIGHTSTATS_APP_KEY', { infer: true });
    if (!appId || !appKey) {
      return {
        ok: true,
        configured: false,
        match: null,
        message:
          'Missing FlightStats credentials. Fill in FLIGHTSTATS_APP_ID and FLIGHTSTATS_APP_KEY in .env to enable real flight verification.',
      };
    }

    try {
      const [y, mo, d] = dto.pickupDate.split('-');
      const url = `https://api.flightstats.com/flex/flightstatus/rest/v2/json/flight/${carrier}/${number}/dep/${y}/${mo}/${d}?appId=${encodeURIComponent(appId)}&appKey=${encodeURIComponent(appKey)}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`flightstats_http_${res.status}`);
      const data = (await res.json()) as {
        flightStatuses?: {
          departureDate?: { dateLocal?: string };
          arrivalDate?: { dateLocal?: string };
        }[];
      };
      const flightStatuses = data.flightStatuses ?? [];
      if (flightStatuses.length === 0) {
        return {
          ok: true,
          configured: true,
          match: false,
          message: 'No flight found for this reference on this date.',
        };
      }
      const flight = flightStatuses[0];
      const schedDep = flight.departureDate?.dateLocal;
      const schedArr = flight.arrivalDate?.dateLocal;
      const pickupInstant = new Date(
        `${dto.pickupDate}T${dto.pickupTime}:00`,
      ).getTime();
      const withinTolerance = (iso: string | undefined) =>
        !!iso &&
        Math.abs(new Date(iso).getTime() - pickupInstant) <=
          FLIGHT_TOLERANCE_MS;
      return {
        ok: true,
        configured: true,
        match: withinTolerance(schedDep) || withinTolerance(schedArr),
        scheduledDeparture: schedDep ?? null,
        scheduledArrival: schedArr ?? null,
      };
    } catch (err) {
      this.logger.warn(`[flight-check] failed: ${(err as Error).message}`);
      throw new BadGatewayException(
        'FlightStats verification unavailable at the moment.',
      );
    }
  }

  // TODO: this loads the entire client and trip tables into memory on every
  // call (no WHERE, no take) and filters/dedupes in JS below. It's an
  // autocomplete endpoint hit on every keystroke, so this should push the
  // normalizeSearch filtering into SQL (or at least cap with `take`) instead
  // of scanning unboundedly as the tables grow.
  async pocSearch(q: string, limit: number): Promise<PocSearchResponseEntity> {
    const query = normalizeSearch(q).trim();
    const seen = new Set<string>();
    const results: { name: string; phone: string | null }[] = [];

    const add = (name: string | null, phone: string | null) => {
      if (!name) return;
      const key = `${normalizeSearch(name)}|${phone ?? ''}`;
      if (seen.has(key)) return;
      if (query && !normalizeSearch(name).includes(query)) return;
      seen.add(key);
      results.push({ name, phone });
    };

    const [clients, trips] = await Promise.all([
      this.prisma.client.findMany({
        select: { pocName: true, pocPhone: true },
      }),
      this.prisma.trip.findMany({ select: { pocName: true, pocPhone: true } }),
    ]);
    for (const c of clients) add(c.pocName, c.pocPhone);
    for (const t of trips) add(t.pocName, t.pocPhone);

    return { results: results.slice(0, Math.min(limit || 8, 15)) };
  }

  async fxRate(currencyRaw: string): Promise<FxRateEntity> {
    const currency = currencyRaw.trim().toUpperCase();
    if (!currency) throw new BadRequestException('Missing currency parameter.');
    const today = new Date().toISOString().slice(0, 10);
    if (currency === 'EUR') return { currency, eurPerUnit: 1, date: today };

    const cached = await this.prisma.fxRateCache.findUnique({
      where: { currency },
    });
    if (cached && cached.fetchedAt.toISOString().slice(0, 10) === today) {
      return { currency, eurPerUnit: cached.eurPerUnit, date: today };
    }

    let rates: Record<string, number>;
    try {
      const res = await fetch(FX_API_URL);
      if (!res.ok) throw new Error(`fx_http_${res.status}`);
      const data = (await res.json()) as {
        result?: string;
        rates?: Record<string, number>;
      };
      if (data.result !== 'success' || !data.rates)
        throw new Error('fx_bad_response');
      rates = data.rates;
    } catch (err) {
      this.logger.warn(`[fx-rate] failed: ${(err as Error).message}`);
      throw new BadGatewayException(
        'Exchange rate service unavailable at the moment.',
      );
    }

    const unitsPerEur = rates[currency];
    if (!unitsPerEur)
      throw new NotFoundException(`Exchange rate unavailable for ${currency}.`);
    const eurPerUnit = 1 / unitsPerEur;
    const fetchedAt = new Date();
    await this.prisma.fxRateCache.upsert({
      where: { currency },
      create: { currency, eurPerUnit, fetchedAt },
      update: { eurPerUnit, fetchedAt },
    });
    return { currency, eurPerUnit, date: today };
  }
}
