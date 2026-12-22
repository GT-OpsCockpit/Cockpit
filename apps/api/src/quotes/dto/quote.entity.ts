import { ApiProperty } from '@nestjs/swagger';
import type { BillingLine } from '@cockpit/shared';
import { ClientBaseEntity } from '../../clients/dto/client.entity';
import type { Prisma } from '../../../generated/prisma/client';

/** A line as it was when the quote was made — see billingLines(). */
export class QuoteLineEntity implements BillingLine {
  /** The booking it comes from, which may be gone since. */
  ref: string;
  date: string;
  time: string;
  passenger: string;
  pickup: string;
  dropoff: string;
  category: string;
  unitPrice: number;
  quantity: number;
  net: number;
  vat: number;
  gross: number;
  noVat: boolean;
}

export class QuoteEntity {
  id: string;
  ref: string;
  clientId: string;
  client: ClientBaseEntity;
  refPo: string | null;
  /** Printed in net prices only. */
  netOnly: boolean;
  /** A day, at midnight UTC. */
  validUntil: Date;

  // Decimal fields serialize as a JSON string — see InvoiceEntity.
  @ApiProperty({ type: 'string' })
  totalHT: Prisma.Decimal;
  @ApiProperty({ type: 'string' })
  totalTTC: Prisma.Decimal;

  lines: QuoteLineEntity[];
  createdAt: Date;
}
