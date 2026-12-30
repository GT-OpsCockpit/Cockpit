import { ApiProperty } from '@nestjs/swagger';
import { ClientEntity } from '../../clients/dto/client.entity';

/** Raw ClientEvent record fields (no relations). */
export class ClientEventBaseEntity {
  id: string;
  /** `CC8-E001` */
  ref: string;
  clientId: string;
  name: string;
  /** When its overview was validated: its bookings can be invoiced since. */
  validatedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

/** Where and when an event happens: each place has its own dates. */
export class ClientEventPlaceEntity {
  id: string;
  eventId: string;
  countryCode: string;
  area: string;
  startDate: Date;
  endDate: Date;
  position: number;
}

/** The place a driver or a vehicle is reserved for, with its event. */
export class LinkedEventPlaceEntity extends ClientEventPlaceEntity {
  event: ClientEventBaseEntity;
}

export class ClientEventEntity extends ClientEventBaseEntity {
  client: ClientEntity;
  places: ClientEventPlaceEntity[];
}

export class ClientEventListEntity {
  data: ClientEventEntity[];
  total: number;
  page: number;
  limit: number;
}

/** What is looked at before an event goes to Invoicing. */
export class ClientEventOverviewEntity {
  event: ClientEventEntity;
  bookings: number;
  /** Ready to invoice: completed, or cancelled with a fee. */
  billable: number;
  /** Neither completed nor cancelled: these reach Invoicing when they are. */
  unfinished: number;
  invoiced: number;
  /** Of the billable and invoiced bookings, as an invoice adds them up. */
  @ApiProperty({ type: 'number' })
  totalHT: number;
  @ApiProperty({ type: 'number' })
  totalTTC: number;
}
