import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { normalizeEmail } from '@cockpit/shared';
import { OkResponseEntity } from '../common/dto/ok-response.entity';
import { CreateVipProviderDto } from './dto/create-vip-provider.dto';
import { UpdateVipProviderDto } from './dto/update-vip-provider.dto';
import { ListVipProvidersQueryDto } from './dto/list-vip-providers-query.dto';
import { VipProviderEntity } from './dto/vip-provider.entity';
import type { Prisma } from '../../generated/prisma/client';

@Injectable()
export class VipProvidersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: ListVipProvidersQueryDto): Promise<VipProviderEntity[]> {
    const where: Prisma.VipProviderWhereInput = {};
    if (query.airportIata?.trim()) {
      where.airports = { has: query.airportIata.trim().toUpperCase() };
    }
    if (query.countryCode?.trim()) {
      where.countryCode = query.countryCode.trim().toUpperCase();
    }
    const search = query.search?.trim();
    if (search) {
      const contains = { contains: search, mode: 'insensitive' as const };
      where.OR = [{ name: contains }, { email: contains }, { airports: { has: search.toUpperCase() } }];
    }
    return this.prisma.vipProvider.findMany({ where, orderBy: { name: 'asc' } });
  }

  async create(dto: CreateVipProviderDto): Promise<VipProviderEntity> {
    return this.prisma.vipProvider.create({
      data: {
        name: dto.name.trim(),
        email: normalizeEmail(dto.email),
        phone: dto.phone,
        countryCode: dto.countryCode.trim().toUpperCase(),
        airports: dto.airports,
        baseRate: dto.baseRate,
        paxIncluded: dto.paxIncluded,
        luggageIncluded: dto.luggageIncluded,
        extraPaxRate: dto.extraPaxRate,
        extraLuggageRate: dto.extraLuggageRate,
        markUpPercent: dto.markUpPercent,
      },
    });
  }

  async update(id: string, dto: UpdateVipProviderDto): Promise<VipProviderEntity> {
    await this.findOrThrow(id);
    return this.prisma.vipProvider.update({
      where: { id },
      data: {
        ...(dto.name !== undefined && { name: dto.name.trim() }),
        ...(dto.email !== undefined && { email: normalizeEmail(dto.email) }),
        ...(dto.phone !== undefined && { phone: dto.phone }),
        ...(dto.countryCode !== undefined && { countryCode: dto.countryCode.trim().toUpperCase() }),
        ...(dto.airports !== undefined && { airports: dto.airports }),
        ...(dto.baseRate !== undefined && { baseRate: dto.baseRate }),
        ...(dto.paxIncluded !== undefined && { paxIncluded: dto.paxIncluded }),
        ...(dto.luggageIncluded !== undefined && { luggageIncluded: dto.luggageIncluded }),
        ...(dto.extraPaxRate !== undefined && { extraPaxRate: dto.extraPaxRate }),
        ...(dto.extraLuggageRate !== undefined && { extraLuggageRate: dto.extraLuggageRate }),
        ...(dto.markUpPercent !== undefined && { markUpPercent: dto.markUpPercent }),
      },
    });
  }

  async delete(id: string): Promise<OkResponseEntity> {
    await this.findOrThrow(id);
    await this.prisma.vipProvider.delete({ where: { id } });
    return { ok: true };
  }

  private async findOrThrow(id: string) {
    const provider = await this.prisma.vipProvider.findUnique({ where: { id } });
    if (!provider) throw new NotFoundException('VIP provider not found.');
    return provider;
  }
}
