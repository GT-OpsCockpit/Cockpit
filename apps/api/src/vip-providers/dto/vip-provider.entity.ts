export class VipProviderRateEntity {
  id: string;
  airportIata: string;
  baseRate: number;
  paxIncluded: number;
  luggageIncluded: number;
  extraPaxRate: number;
  extraLuggageRate: number;
  markUpPercent: number;
}

export class VipProviderEntity {
  id: string;
  name: string;
  email: string;
  phone: string;
  countryCode: string;
  rates: VipProviderRateEntity[];
  createdAt: Date;
  updatedAt: Date;
}

/** An airport offered in the provider form's picker. */
export class VipAirportEntity {
  iata: string;
  name: string;
}
