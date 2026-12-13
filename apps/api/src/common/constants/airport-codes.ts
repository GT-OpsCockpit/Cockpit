/**
 * Airports a dispatcher types by their IATA code ("LBG", "NCE"), with the name
 * the places search is actually asked for.
 *
 * Google Places' text search reads "LBG" as a word, not as a code, and
 * answers with whatever business happens to match — so a code is turned into
 * the airport's name before searching (GeoService.placeSearch). Business and
 * private-aviation airports are listed alongside the big ones; add a line here
 * when a code that matters is not found.
 */
export interface AirportCode {
  iata: string;
  query: string;
}

export const AIRPORT_CODES: AirportCode[] = [
  // Paris
  { iata: 'LBG', query: 'Aéroport de Paris-Le Bourget, Le Bourget, France' },
  {
    iata: 'CDG',
    query: 'Aéroport Paris-Charles de Gaulle, Roissy-en-France, France',
  },
  { iata: 'ORY', query: 'Aéroport de Paris-Orly, Orly, France' },
  { iata: 'BVA', query: 'Aéroport de Paris-Beauvais, Tillé, France' },
  { iata: 'TNF', query: 'Aérodrome de Toussus-le-Noble, France' },
  // Côte d'Azur and the rest of France
  { iata: 'NCE', query: "Aéroport Nice Côte d'Azur, Nice, France" },
  { iata: 'CEQ', query: 'Aéroport Cannes-Mandelieu, Cannes, France' },
  { iata: 'LTT', query: 'Aéroport de La Môle Saint-Tropez, La Môle, France' },
  { iata: 'TLN', query: 'Aéroport Toulon-Hyères, Hyères, France' },
  { iata: 'MRS', query: 'Aéroport Marseille Provence, Marignane, France' },
  {
    iata: 'LYS',
    query: 'Aéroport de Lyon-Saint-Exupéry, Colombier-Saugnieu, France',
  },
  { iata: 'BOD', query: 'Aéroport de Bordeaux-Mérignac, Mérignac, France' },
  { iata: 'TLS', query: 'Aéroport de Toulouse-Blagnac, Blagnac, France' },
  { iata: 'NTE', query: 'Aéroport de Nantes Atlantique, Bouguenais, France' },
  { iata: 'LIL', query: 'Aéroport de Lille-Lesquin, Lesquin, France' },
  { iata: 'SXB', query: 'Aéroport de Strasbourg, Entzheim, France' },
  {
    iata: 'MPL',
    query: 'Aéroport de Montpellier-Méditerranée, Mauguio, France',
  },
  {
    iata: 'AJA',
    query: 'Aéroport d’Ajaccio Napoléon Bonaparte, Ajaccio, France',
  },
  { iata: 'BIA', query: 'Aéroport de Bastia Poretta, Lucciana, France' },
  { iata: 'CMF', query: 'Aéroport de Chambéry-Savoie, Viviers-du-Lac, France' },
  {
    iata: 'GNB',
    query: 'Aéroport de Grenoble-Isère, Saint-Étienne-de-Saint-Geoirs, France',
  },
  // Monaco
  { iata: 'MCM', query: 'Héliport de Monaco, Fontvieille, Monaco' },
  // Switzerland
  { iata: 'GVA', query: 'Aéroport de Genève, Genève, Switzerland' },
  { iata: 'ZRH', query: 'Zurich Airport, Kloten, Switzerland' },
  {
    iata: 'BSL',
    query: 'EuroAirport Basel Mulhouse Freiburg, Saint-Louis, France',
  },
  { iata: 'SIR', query: 'Sion Airport, Sion, Switzerland' },
  { iata: 'LUG', query: 'Lugano Airport, Agno, Switzerland' },
  // United Kingdom
  { iata: 'LHR', query: 'London Heathrow Airport, United Kingdom' },
  { iata: 'LGW', query: 'London Gatwick Airport, United Kingdom' },
  { iata: 'STN', query: 'London Stansted Airport, United Kingdom' },
  { iata: 'LTN', query: 'London Luton Airport, United Kingdom' },
  { iata: 'LCY', query: 'London City Airport, United Kingdom' },
  { iata: 'FAB', query: 'Farnborough Airport, United Kingdom' },
  { iata: 'BQH', query: 'London Biggin Hill Airport, United Kingdom' },
  { iata: 'MAN', query: 'Manchester Airport, United Kingdom' },
  { iata: 'EDI', query: 'Edinburgh Airport, United Kingdom' },
  // Italy
  { iata: 'FCO', query: 'Rome Fiumicino Airport, Italy' },
  { iata: 'MXP', query: 'Milan Malpensa Airport, Italy' },
  { iata: 'LIN', query: 'Milan Linate Airport, Italy' },
  { iata: 'VCE', query: 'Venice Marco Polo Airport, Italy' },
  { iata: 'FLR', query: 'Florence Airport, Italy' },
  { iata: 'NAP', query: 'Naples International Airport, Italy' },
  { iata: 'OLB', query: 'Olbia Costa Smeralda Airport, Italy' },
  // Spain and Portugal
  { iata: 'MAD', query: 'Madrid-Barajas Airport, Spain' },
  { iata: 'BCN', query: 'Barcelona–El Prat Airport, Spain' },
  { iata: 'PMI', query: 'Palma de Mallorca Airport, Spain' },
  { iata: 'IBZ', query: 'Ibiza Airport, Spain' },
  { iata: 'AGP', query: 'Málaga Airport, Spain' },
  { iata: 'LIS', query: 'Lisbon Airport, Portugal' },
  // Germany, Benelux, Austria, Greece, Turkey
  { iata: 'FRA', query: 'Frankfurt Airport, Germany' },
  { iata: 'MUC', query: 'Munich Airport, Germany' },
  { iata: 'BER', query: 'Berlin Brandenburg Airport, Germany' },
  { iata: 'DUS', query: 'Düsseldorf Airport, Germany' },
  { iata: 'HAM', query: 'Hamburg Airport, Germany' },
  { iata: 'AMS', query: 'Amsterdam Airport Schiphol, Netherlands' },
  { iata: 'BRU', query: 'Brussels Airport, Belgium' },
  { iata: 'LUX', query: 'Luxembourg Airport, Luxembourg' },
  { iata: 'VIE', query: 'Vienna International Airport, Austria' },
  { iata: 'ATH', query: 'Athens International Airport, Greece' },
  { iata: 'IST', query: 'Istanbul Airport, Türkiye' },
  // Middle East and North America
  { iata: 'DXB', query: 'Dubai International Airport, United Arab Emirates' },
  { iata: 'DOH', query: 'Hamad International Airport, Doha, Qatar' },
  {
    iata: 'JFK',
    query: 'John F. Kennedy International Airport, New York, United States',
  },
  { iata: 'EWR', query: 'Newark Liberty International Airport, United States' },
  { iata: 'TEB', query: 'Teterboro Airport, United States' },
  { iata: 'LAX', query: 'Los Angeles International Airport, United States' },
  { iata: 'MIA', query: 'Miami International Airport, United States' },
];

const BY_IATA = new Map(AIRPORT_CODES.map((a) => [a.iata, a]));

/** The airport a search text names by its IATA code ("lbg", "LBG"), or undefined. */
export function airportForCode(q: string): AirportCode | undefined {
  const code = q.trim().toUpperCase();
  return /^[A-Z]{3}$/.test(code) ? BY_IATA.get(code) : undefined;
}
