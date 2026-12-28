export interface AirportCode {
  iata: string;
  lat: number;
  lon: number;
  /** City shown for it, whatever the time zone says ("Nice", not "Paris"). */
  city: string;
  /** What the places search is asked for. */
  query: string;
}

export declare const AIRPORT_CODES: AirportCode[];
export declare function airportForCode(q: string | null | undefined): AirportCode | undefined;
export declare function airportNear(lat: number, lon: number): AirportCode | undefined;
