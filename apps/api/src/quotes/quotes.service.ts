import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { billingLines } from '@cockpit/shared';
import type { Prisma } from '../../generated/prisma/client';
import { OkResponseEntity } from '../common/dto/ok-response.entity';
import { RefCounterService } from '../common/ref-counter/ref-counter.service';
import { EnvironmentVariables } from '../config/env.validation';
import { billingTotals } from '../invoices/billing-totals';
import { PrismaService } from '../prisma/prisma.service';
import { CreateQuoteDto } from './dto/create-quote.dto';
import { QuoteIssuerEntity } from './dto/quote-issuer.entity';
import { QuoteEntity, QuoteLineEntity } from './dto/quote.entity';

const INCLUDE = { client: true } as const;

type QuoteRow = Prisma.QuoteGetPayload<{ include: typeof INCLUDE }>;

const toEntity = (quote: QuoteRow): QuoteEntity => ({
  ...quote,
  lines: quote.lines as unknown as QuoteLineEntity[],
});

/** Quotes made from bookings, frozen once made (docs/feature-requests/quote-page.md). */
@Injectable()
export class QuotesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly refCounter: RefCounterService,
    private readonly config: ConfigService<EnvironmentVariables, true>,
  ) {}

  async list(): Promise<QuoteEntity[]> {
    const quotes = await this.prisma.quote.findMany({
      include: INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
    return quotes.map(toEntity);
  }

  async issuer(): Promise<QuoteIssuerEntity> {
    const company = await this.prisma.companyInfo.findFirst({
      select: {
        name: true,
        legalName: true,
        street1: true,
        zipCode: true,
        city: true,
        countryCode: true,
        vatNbr: true,
        email: true,
      },
    });
    return company ?? {};
  }

  async create(dto: CreateQuoteDto): Promise<QuoteEntity> {
    const refs = [...new Set(dto.tripRefs)];
    const trips = await this.prisma.trip.findMany({
      where: { ref: { in: refs } },
      include: {
        client: { select: { ref: true } },
        vehicleType: true,
        extras: { orderBy: { position: 'asc' } },
      },
    });

    // Unlike an invoice, nothing is dropped in silence: the customer would be
    // quoted for less than what was ticked.
    const quotable = new Set(
      trips
        .filter(
          (t) => !t.invoiced && !t.assignmentCancelled && t.priceEur != null,
        )
        .map((t) => t.ref),
    );
    const refused = refs.filter((ref) => !quotable.has(ref));
    if (refused.length > 0) {
      throw new BadRequestException(
        `Cannot be quoted (no price, already invoiced, cancelled or deleted): ${refused.join(', ')}.`,
      );
    }
    const [clientId, ...others] = new Set(trips.map((t) => t.clientId));
    if (others.length > 0) {
      throw new BadRequestException(
        'A quote is for the bookings of a single customer or event.',
      );
    }

    const vatRate =
      this.config.get('DEFAULT_VAT_RATE_PERCENT', { infer: true }) / 100;
    const quote = await this.prisma.quote.create({
      data: {
        ref: await this.nextRef(trips[0].client.ref),
        clientId,
        refPo: dto.refPo?.trim() || null,
        validUntil: new Date(dto.validUntil),
        netOnly: !!dto.netOnly,
        ...billingTotals(trips, vatRate),
        lines: billingLines(trips, vatRate) as unknown as Prisma.InputJsonArray,
      },
      include: INCLUDE,
    });
    return toEntity(quote);
  }

  /** `Q-CC11-Q001`: each account counts its own quotes. */
  private async nextRef(clientRef: string): Promise<string> {
    const seq = await this.refCounter.next(`quote:${clientRef}`);
    return `Q-${clientRef}-Q${String(seq).padStart(3, '0')}`;
  }

  /** The number is not given again: the counter keeps going. */
  async delete(ref: string): Promise<OkResponseEntity> {
    const { count } = await this.prisma.quote.deleteMany({ where: { ref } });
    if (count === 0) throw new NotFoundException(`Quote ${ref} not found.`);
    return { ok: true };
  }
}
