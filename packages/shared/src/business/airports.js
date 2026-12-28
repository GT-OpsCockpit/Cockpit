/**
 * Airports a dispatcher types by their IATA code ("LBG", "NCE"): the city to
 * show for each, where it is, and the name the places search is asked for.
 *
 * Google Places' text search reads "LBG" as a word, not as a code, and
 * answers with whatever business happens to match — so a code is turned into
 * the airport's name before searching (GeoService.placeSearch). Business and
 * private-aviation airports are listed alongside the big ones; add a line here
 * when a code that matters is not found.
 *
 * Codes and positions from the OurAirports list, 2026-12-28. The city is the
 * one the airport serves, not the commune it stands in.
 *
 * Plain JS (not .ts) for the same reason as validation/email.js — see the
 * comment there.
 */
export const AIRPORT_CODES = [
  // Paris
  { iata: 'LBG', lat: 48.962, lon: 2.437, city: 'Paris', query: 'Aéroport de Paris-Le Bourget, Le Bourget, France' },
  { iata: 'CDG', lat: 49.009, lon: 2.554, city: 'Paris', query: 'Aéroport Paris-Charles de Gaulle, Roissy-en-France, France' },
  { iata: 'ORY', lat: 48.729, lon: 2.359, city: 'Paris', query: 'Aéroport de Paris-Orly, Orly, France' },
  { iata: 'BVA', lat: 49.454, lon: 2.113, city: 'Beauvais', query: 'Aéroport de Paris-Beauvais, Tillé, France' },
  { iata: 'TNF', lat: 48.752, lon: 2.106, city: 'Toussus-le-Noble', query: 'Aérodrome de Toussus-le-Noble, France' },
  // Côte d'Azur and the rest of France
  { iata: 'NCE', lat: 43.658, lon: 7.216, city: 'Nice', query: "Aéroport Nice Côte d'Azur, Nice, France" },
  { iata: 'CEQ', lat: 43.548, lon: 6.955, city: 'Cannes', query: 'Aéroport Cannes-Mandelieu, Cannes, France' },
  { iata: 'LTT', lat: 43.205, lon: 6.482, city: 'Saint-Tropez', query: 'Aéroport de La Môle Saint-Tropez, La Môle, France' },
  { iata: 'TLN', lat: 43.097, lon: 6.146, city: 'Toulon', query: 'Aéroport Toulon-Hyères, Hyères, France' },
  { iata: 'MRS', lat: 43.438, lon: 5.213, city: 'Marseille', query: 'Aéroport Marseille Provence, Marignane, France' },
  { iata: 'LYS', lat: 45.726, lon: 5.090, city: 'Lyon', query: 'Aéroport de Lyon-Saint-Exupéry, Colombier-Saugnieu, France' },
  { iata: 'BOD', lat: 44.829, lon: -0.715, city: 'Bordeaux', query: 'Aéroport de Bordeaux-Mérignac, Mérignac, France' },
  { iata: 'TLS', lat: 43.629, lon: 1.364, city: 'Toulouse', query: 'Aéroport de Toulouse-Blagnac, Blagnac, France' },
  { iata: 'NTE', lat: 47.153, lon: -1.611, city: 'Nantes', query: 'Aéroport de Nantes Atlantique, Bouguenais, France' },
  { iata: 'LIL', lat: 50.567, lon: 3.102, city: 'Lille', query: 'Aéroport de Lille-Lesquin, Lesquin, France' },
  { iata: 'SXB', lat: 48.538, lon: 7.628, city: 'Strasbourg', query: 'Aéroport de Strasbourg, Entzheim, France' },
  { iata: 'MPL', lat: 43.576, lon: 3.963, city: 'Montpellier', query: 'Aéroport de Montpellier-Méditerranée, Mauguio, France' },
  { iata: 'AJA', lat: 41.924, lon: 8.803, city: 'Ajaccio', query: 'Aéroport d’Ajaccio Napoléon Bonaparte, Ajaccio, France' },
  { iata: 'BIA', lat: 42.553, lon: 9.484, city: 'Bastia', query: 'Aéroport de Bastia Poretta, Lucciana, France' },
  { iata: 'CMF', lat: 45.638, lon: 5.880, city: 'Chambéry', query: 'Aéroport de Chambéry-Savoie, Viviers-du-Lac, France' },
  { iata: 'GNB', lat: 45.363, lon: 5.329, city: 'Grenoble', query: 'Aéroport de Grenoble-Isère, Saint-Étienne-de-Saint-Geoirs, France' },
  { iata: 'AVN', lat: 43.907, lon: 4.902, city: 'Avignon', query: 'Aéroport Avignon-Provence, Avignon, France' },
  { iata: 'BES', lat: 48.448, lon: -4.419, city: 'Brest', query: 'Aéroport Brest Bretagne, Guipavas, France' },
  { iata: 'BIQ', lat: 43.468, lon: -1.523, city: 'Biarritz', query: 'Aéroport de Biarritz Pays Basque, Biarritz, France' },
  { iata: 'BVE', lat: 45.040, lon: 1.486, city: 'Brive', query: 'Aéroport de Brive-Vallée de la Dordogne, Nespouls, France' },
  { iata: 'BZR', lat: 43.324, lon: 3.354, city: 'Béziers', query: 'Aéroport de Béziers Cap d’Agde, Portiragnes, France' },
  { iata: 'CCF', lat: 43.216, lon: 2.306, city: 'Carcassonne', query: 'Aéroport de Carcassonne, Carcassonne, France' },
  { iata: 'CFE', lat: 45.787, lon: 3.169, city: 'Clermont-Ferrand', query: 'Aéroport de Clermont-Ferrand Auvergne, Aulnat, France' },
  { iata: 'CFR', lat: 49.177, lon: -0.455, city: 'Caen', query: 'Aéroport de Caen-Carpiquet, Carpiquet, France' },
  { iata: 'CLY', lat: 42.530, lon: 8.793, city: 'Calvi', query: 'Aéroport de Calvi-Sainte-Catherine, Calvi, France' },
  { iata: 'CTT', lat: 43.252, lon: 5.785, city: 'Le Castellet', query: 'Aéroport du Castellet, Le Castellet, France' },
  { iata: 'DLE', lat: 47.039, lon: 5.428, city: 'Dole', query: 'Aéroport de Dole-Jura, Tavaux, France' },
  { iata: 'DNR', lat: 48.588, lon: -2.080, city: 'Dinard', query: 'Aéroport de Dinard-Pleurtuit-Saint-Malo, Pleurtuit, France' },
  { iata: 'DOL', lat: 49.365, lon: 0.154, city: 'Deauville', query: 'Aéroport de Deauville-Normandie, Deauville, France' },
  { iata: 'ETZ', lat: 48.982, lon: 6.251, city: 'Metz-Nancy', query: 'Aéroport Metz-Nancy-Lorraine, Goin, France' },
  { iata: 'FNI', lat: 43.757, lon: 4.416, city: 'Nîmes', query: 'Aéroport de Nîmes-Alès-Camargue-Cévennes, Saint-Gilles, France' },
  { iata: 'FSC', lat: 41.502, lon: 9.097, city: 'Figari', query: 'Aéroport de Figari-Sud-Corse, Figari, France' },
  { iata: 'LDE', lat: 43.179, lon: -0.006, city: 'Tarbes-Lourdes', query: 'Aéroport de Tarbes-Lourdes-Pyrénées, Juillan, France' },
  { iata: 'LIG', lat: 45.863, lon: 1.179, city: 'Limoges', query: 'Aéroport de Limoges-Bellegarde, Limoges, France' },
  { iata: 'LRH', lat: 46.179, lon: -1.195, city: 'La Rochelle', query: 'Aéroport de La Rochelle-Île de Ré, La Rochelle, France' },
  { iata: 'LTQ', lat: 50.518, lon: 1.622, city: 'Le Touquet', query: 'Aéroport du Touquet-Paris-Plage, Le Touquet, France' },
  { iata: 'LYN', lat: 45.728, lon: 4.944, city: 'Lyon', query: 'Aéroport de Lyon-Bron, Bron, France' },
  { iata: 'NCY', lat: 45.929, lon: 6.099, city: 'Annecy', query: 'Aéroport d’Annecy Haute-Savoie Mont-Blanc, Annecy, France' },
  { iata: 'PGF', lat: 42.740, lon: 2.871, city: 'Perpignan', query: 'Aéroport de Perpignan-Rivesaltes, Perpignan, France' },
  { iata: 'PUF', lat: 43.380, lon: -0.419, city: 'Pau', query: 'Aéroport Pau-Pyrénées, Uzein, France' },
  { iata: 'RNS', lat: 48.069, lon: -1.735, city: 'Rennes', query: 'Aéroport de Rennes Bretagne, Saint-Jacques-de-la-Lande, France' },
  { iata: 'TUF', lat: 47.432, lon: 0.728, city: 'Tours', query: 'Aéroport de Tours Val de Loire, Tours, France' },
  // Monaco
  { iata: 'MCM', lat: 43.726, lon: 7.420, city: 'Monaco', query: 'Héliport de Monaco, Fontvieille, Monaco' },
  // Switzerland
  { iata: 'GVA', lat: 46.238, lon: 6.109, city: 'Geneva', query: 'Aéroport de Genève, Genève, Switzerland' },
  { iata: 'ZRH', lat: 47.458, lon: 8.548, city: 'Zurich', query: 'Zurich Airport, Kloten, Switzerland' },
  { iata: 'BSL', lat: 47.601, lon: 7.521, city: 'Basel-Mulhouse', query: 'EuroAirport Basel Mulhouse Freiburg, Saint-Louis, France' },
  { iata: 'SIR', lat: 46.219, lon: 7.327, city: 'Sion', query: 'Sion Airport, Sion, Switzerland' },
  { iata: 'LUG', lat: 46.004, lon: 8.911, city: 'Lugano', query: 'Lugano Airport, Agno, Switzerland' },
  { iata: 'BRN', lat: 46.913, lon: 7.499, city: 'Bern', query: 'Bern Airport, Belp, Switzerland' },
  // United Kingdom
  { iata: 'LHR', lat: 51.471, lon: -0.460, city: 'London', query: 'London Heathrow Airport, United Kingdom' },
  { iata: 'LGW', lat: 51.149, lon: -0.186, city: 'London', query: 'London Gatwick Airport, United Kingdom' },
  { iata: 'STN', lat: 51.885, lon: 0.235, city: 'London', query: 'London Stansted Airport, United Kingdom' },
  { iata: 'LTN', lat: 51.875, lon: -0.368, city: 'London', query: 'London Luton Airport, United Kingdom' },
  { iata: 'LCY', lat: 51.505, lon: 0.055, city: 'London', query: 'London City Airport, United Kingdom' },
  { iata: 'FAB', lat: 51.276, lon: -0.776, city: 'Farnborough', query: 'Farnborough Airport, United Kingdom' },
  { iata: 'BQH', lat: 51.331, lon: 0.032, city: 'London', query: 'London Biggin Hill Airport, United Kingdom' },
  { iata: 'OXF', lat: 51.837, lon: -1.320, city: 'Oxford', query: 'London Oxford Airport, Kidlington, United Kingdom' },
  { iata: 'MAN', lat: 53.349, lon: -2.280, city: 'Manchester', query: 'Manchester Airport, United Kingdom' },
  { iata: 'EDI', lat: 55.950, lon: -3.372, city: 'Edinburgh', query: 'Edinburgh Airport, United Kingdom' },
  // Italy
  { iata: 'FCO', lat: 41.805, lon: 12.252, city: 'Rome', query: 'Rome Fiumicino Airport, Italy' },
  { iata: 'MXP', lat: 45.631, lon: 8.728, city: 'Milan', query: 'Milan Malpensa Airport, Italy' },
  { iata: 'LIN', lat: 45.445, lon: 9.277, city: 'Milan', query: 'Milan Linate Airport, Italy' },
  { iata: 'VCE', lat: 45.505, lon: 12.352, city: 'Venice', query: 'Venice Marco Polo Airport, Italy' },
  { iata: 'FLR', lat: 43.809, lon: 11.203, city: 'Florence', query: 'Florence Airport, Italy' },
  { iata: 'NAP', lat: 40.886, lon: 14.291, city: 'Naples', query: 'Naples International Airport, Italy' },
  { iata: 'OLB', lat: 40.899, lon: 9.518, city: 'Olbia', query: 'Olbia Costa Smeralda Airport, Italy' },
  // Spain and Portugal
  { iata: 'MAD', lat: 40.493, lon: -3.572, city: 'Madrid', query: 'Madrid-Barajas Airport, Spain' },
  { iata: 'BCN', lat: 41.297, lon: 2.078, city: 'Barcelona', query: 'Barcelona–El Prat Airport, Spain' },
  { iata: 'PMI', lat: 39.552, lon: 2.739, city: 'Palma de Mallorca', query: 'Palma de Mallorca Airport, Spain' },
  { iata: 'IBZ', lat: 38.873, lon: 1.373, city: 'Ibiza', query: 'Ibiza Airport, Spain' },
  { iata: 'AGP', lat: 36.678, lon: -4.500, city: 'Málaga', query: 'Málaga Airport, Spain' },
  { iata: 'TFS', lat: 28.044, lon: -16.573, city: 'Tenerife', query: 'Tenerife South Airport, Spain' },
  { iata: 'LIS', lat: 38.781, lon: -9.136, city: 'Lisbon', query: 'Lisbon Airport, Portugal' },
  // Germany, Benelux, Austria, Greece, Turkey
  { iata: 'FRA', lat: 50.027, lon: 8.558, city: 'Frankfurt', query: 'Frankfurt Airport, Germany' },
  { iata: 'MUC', lat: 48.354, lon: 11.786, city: 'Munich', query: 'Munich Airport, Germany' },
  { iata: 'BER', lat: 52.362, lon: 13.502, city: 'Berlin', query: 'Berlin Brandenburg Airport, Germany' },
  { iata: 'DUS', lat: 51.290, lon: 6.767, city: 'Düsseldorf', query: 'Düsseldorf Airport, Germany' },
  { iata: 'HAM', lat: 53.630, lon: 9.988, city: 'Hamburg', query: 'Hamburg Airport, Germany' },
  { iata: 'AMS', lat: 52.309, lon: 4.764, city: 'Amsterdam', query: 'Amsterdam Airport Schiphol, Netherlands' },
  { iata: 'BRU', lat: 50.901, lon: 4.484, city: 'Brussels', query: 'Brussels Airport, Belgium' },
  { iata: 'LUX', lat: 49.627, lon: 6.212, city: 'Luxembourg', query: 'Luxembourg Airport, Luxembourg' },
  { iata: 'VIE', lat: 48.110, lon: 16.570, city: 'Vienna', query: 'Vienna International Airport, Austria' },
  { iata: 'ATH', lat: 37.936, lon: 23.945, city: 'Athens', query: 'Athens International Airport, Greece' },
  { iata: 'IST', lat: 41.275, lon: 28.732, city: 'Istanbul', query: 'Istanbul Airport, Türkiye' },
  // Middle East and United States
  { iata: 'DXB', lat: 25.250, lon: 55.371, city: 'Dubai', query: 'Dubai International Airport, United Arab Emirates' },
  { iata: 'DOH', lat: 25.273, lon: 51.608, city: 'Doha', query: 'Hamad International Airport, Doha, Qatar' },
  { iata: 'TLV', lat: 32.011, lon: 34.887, city: 'Tel Aviv', query: 'Ben Gurion Airport, Israel' },
  { iata: 'JFK', lat: 40.639, lon: -73.779, city: 'New York', query: 'John F. Kennedy International Airport, New York, United States' },
  { iata: 'EWR', lat: 40.689, lon: -74.171, city: 'Newark', query: 'Newark Liberty International Airport, United States' },
  { iata: 'TEB', lat: 40.850, lon: -74.061, city: 'Teterboro', query: 'Teterboro Airport, United States' },
  { iata: 'LAX', lat: 33.943, lon: -118.408, city: 'Los Angeles', query: 'Los Angeles International Airport, United States' },
  { iata: 'VNY', lat: 34.210, lon: -118.490, city: 'Los Angeles', query: 'Van Nuys Airport, Los Angeles, United States' },
  { iata: 'COS', lat: 38.806, lon: -104.701, city: 'Colorado Springs', query: 'Colorado Springs Airport, United States' },
  { iata: 'MIA', lat: 25.796, lon: -80.290, city: 'Miami', query: 'Miami International Airport, United States' },
];

const BY_IATA = new Map(AIRPORT_CODES.map((a) => [a.iata, a]));

/** The airport a text names by its IATA code ("lbg", "LBG"), or undefined. */
export function airportForCode(q) {
  return BY_IATA.get((q ?? '').trim().toUpperCase());
}

const NEAR_KM = 5;

/**
 * The listed airport a place found at this position belongs to, or undefined.
 * The places search names an airport or one of its terminals but not its code.
 * 5 km covers the largest airports and is less than what separates two of them
 * (Le Bourget and Charles de Gaulle are 9 km apart).
 */
export function airportNear(lat, lon) {
  let nearest;
  let best = NEAR_KM;
  for (const airport of AIRPORT_CODES) {
    const y = (airport.lat - lat) * 111.2;
    const x = (airport.lon - lon) * 111.2 * Math.cos((lat * Math.PI) / 180);
    const km = Math.hypot(x, y);
    if (km < best) {
      best = km;
      nearest = airport;
    }
  }
  return nearest;
}
