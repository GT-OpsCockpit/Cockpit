export class VipProviderRateEntity {
  id: string;
  airportIata: string;
  baseRate: number;
  paxIncluded: number;
  luggageIncluded: number;
  extraPaxRate: number;
  extraLuggageRate: number;
  markUpPercent: number;
  sameForDepartures: boolean;
  departureBaseRate: number | null;
  departurePaxIncluded: number | null;
  departureLuggageIncluded: number | null;
  departureExtraPaxRate: number | null;
  departureExtraLuggageRate: number | null;
  departureMarkUpPercent: number | null;
}

export class VipProviderEntity {
  id: string;
  name: string;
  email: string;
  phone: string;
  countryCode: string;
  pricesIncludeVat: boolean;
  rates: VipProviderRateEntity[];
  createdAt: Date;
  updatedAt: Date;
}

/** An airport offered in the provider form's picker. */
export class VipAirportEntity {
  iata: string;
  name: string;
}
