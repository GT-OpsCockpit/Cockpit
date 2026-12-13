import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { normalizeEmail } from '@cockpit/shared';
import { OkResponseEntity } from '../common/dto/ok-response.entity';
import { AIRPORT_CODES } from '../common/constants/airport-codes';
import {
  CreateVipProviderDto,
  VipProviderRateDto,
} from './dto/create-vip-provider.dto';
import { UpdateVipProviderDto } from './dto/update-vip-provider.dto';
import { ListVipProvidersQueryDto } from './dto/list-vip-providers-query.dto';
import { VipAirportEntity, VipProviderEntity } from './dto/vip-provider.entity';
import type { Prisma } from '../../generated/prisma/client';

const WITH_RATES = {
  rates: { orderBy: { airportIata: 'asc' as const } },
} satisfies Prisma.VipProviderInclude;

/** What is stored for one airport: the departures' own grid only when it is not the arrivals'. */
function rateData(r: VipProviderRateDto) {
  const own = r.sameForDepartures === false;
  return {
    airportIata: r.airportIata,
    baseRate: r.baseRate,
    paxIncluded: r.paxIncluded,
    luggageIncluded: r.luggageIncluded,
    extraPaxRate: r.extraPaxRate,
    extraLuggageRate: r.extraLuggageRate,
    markUpPercent: r.markUpPercent,
    sameForDepartures: !own,
    departureBaseRate: own ? (r.departureBaseRate ?? null) : null,
    departurePaxIncluded: own ? (r.departurePaxIncluded ?? null) : null,
    departureLuggageIncluded: own ? (r.departureLuggageIncluded ?? null) : null,
    departureExtraPaxRate: own ? (r.departureExtraPaxRate ?? null) : null,
    departureExtraLuggageRate: own
      ? (r.departureExtraLuggageRate ?? null)
      : null,
    departureMarkUpPercent: own ? (r.departureMarkUpPercent ?? null) : null,
  };
}

/** VAT-inclusive prices only exist for a provider in France. */
const includesVat = (countryCode: string, wanted: boolean) =>
  countryCode.trim().toUpperCase() === 'FR' && wanted;

/** No airport may be listed twice: each carries its own rates. */
function assertDistinctAirports(rates: VipProviderRateDto[]) {
  const seen = new Set<string>();
  for (const { airportIata } of rates) {
    if (seen.has(airportIata)) {
      throw new BadRequestException(`Airport ${airportIata} is listed twice.`);
    }
    seen.add(airportIata);
  }
}

@Injectable()
export class VipProvidersService {
  constructor(private readonly prisma: PrismaService) {}

  /** The airports the form offers: the ones the app knows by IATA code. */
  airports(): VipAirportEntity[] {
    return AIRPORT_CODES.map((a) => ({
      iata: a.iata,
      name: a.query.split(',')[0].trim(),
    })).sort((a, b) => a.name.localeCompare(b.name));
  }

  async list(query: ListVipProvidersQueryDto): Promise<VipProviderEntity[]> {
    const where: Prisma.VipProviderWhereInput = {};
    const and: Prisma.VipProviderWhereInput[] = [];
    if (query.airportIata?.trim()) {
      and.push({
        rates: {
          some: { airportIata: query.airportIata.trim().toUpperCase() },
        },
      });
    }
    if (query.countryCode?.trim()) {
      and.push({ countryCode: query.countryCode.trim().toUpperCase() });
    }
    const search = query.search?.trim();
    if (search) {
      const contains = { contains: search, mode: 'insensitive' as const };
      and.push({
        OR: [
          { name: contains },
          { email: contains },
          { rates: { some: { airportIata: search.toUpperCase() } } },
        ],
      });
    }
    if (and.length > 0) where.AND = and;
    return this.prisma.vipProvider.findMany({
      where,
      include: WITH_RATES,
      orderBy: { name: 'asc' },
    });
  }

  async create(dto: CreateVipProviderDto): Promise<VipProviderEntity> {
    assertDistinctAirports(dto.rates);
    return this.prisma.vipProvider.create({
      data: {
        name: dto.name.trim(),
        email: normalizeEmail(dto.email),
        phone: dto.phone,
        countryCode: dto.countryCode.trim().toUpperCase(),
        pricesIncludeVat: includesVat(dto.countryCode, dto.pricesIncludeVat),
        rates: { create: dto.rates.map(rateData) },
      },
      include: WITH_RATES,
    });
  }

  async update(
    id: string,
    dto: UpdateVipProviderDto,
  ): Promise<VipProviderEntity> {
    await this.findOrThrow(id);
    if (dto.rates) assertDistinctAirports(dto.rates);
    const data: Prisma.VipProviderUpdateInput = {
      ...(dto.name !== undefined && { name: dto.name.trim() }),
      ...(dto.email !== undefined && { email: normalizeEmail(dto.email) }),
      ...(dto.phone !== undefined && { phone: dto.phone }),
      ...(dto.countryCode !== undefined && {
        countryCode: dto.countryCode.trim().toUpperCase(),
      }),
      ...(dto.pricesIncludeVat !== undefined && {
        pricesIncludeVat:
          dto.countryCode !== undefined
            ? includesVat(dto.countryCode, dto.pricesIncludeVat)
            : dto.pricesIncludeVat,
      }),
    };
    if (dto.rates === undefined) {
      return this.prisma.vipProvider.update({
        where: { id },
        data,
        include: WITH_RATES,
      });
    }
    // The rates are replaced as a whole: the form always sends the full list.
    const [, updated] = await this.prisma.$transaction([
      this.prisma.vipProviderRate.deleteMany({ where: { providerId: id } }),
      this.prisma.vipProvider.update({
        where: { id },
        data: { ...data, rates: { create: dto.rates.map(rateData) } },
        include: WITH_RATES,
      }),
    ]);
    return updated;
  }

  async delete(id: string): Promise<OkResponseEntity> {
    await this.findOrThrow(id);
    await this.prisma.vipProvider.delete({ where: { id } });
    return { ok: true };
  }

  private async findOrThrow(id: string) {
    const provider = await this.prisma.vipProvider.findUnique({
      where: { id },
    });
    if (!provider) throw new NotFoundException('VIP provider not found.');
    return provider;
  }
}
