export class VipProviderEntity {
  id: string;
  name: string;
  email: string;
  phone: string;
  countryCode: string;
  airports: string[];
  baseRate: number;
  paxIncluded: number;
  luggageIncluded: number;
  extraPaxRate: number;
  extraLuggageRate: number;
  markUpPercent: number;
  createdAt: Date;
  updatedAt: Date;
}
