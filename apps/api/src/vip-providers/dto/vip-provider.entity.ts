export class VipProviderEntity {
  id: string;
  name: string;
  airportIata: string;
  airportName: string | null;
  city: string | null;
  countryCode: string | null;
  contactName: string | null;
  email: string;
  phone: string | null;
  website: string | null;
  services: string | null;
  notes: string | null;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}
