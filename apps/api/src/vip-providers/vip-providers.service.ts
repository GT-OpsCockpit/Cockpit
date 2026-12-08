import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { normalizeEmail } from '@cockpit/shared';
import { OkResponseEntity } from '../common/dto/ok-response.entity';
import { CreateVipProviderDto } from './dto/create-vip-provider.dto';
import { UpdateVipProviderDto } from './dto/update-vip-provider.dto';
import { ListVipProvidersQueryDto } from './dto/list-vip-providers-query.dto';
import { VipProviderEntity } from './dto/vip-provider.entity';
import type { Prisma } from '../../generated/prisma/client';

/** A blank optional field is stored as "no value". */
const orNull = (value: string | undefined) => value?.trim() || null;

@Injectable()
export class VipProvidersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: ListVipProvidersQueryDto): Promise<VipProviderEntity[]> {
    const where: Prisma.VipProviderWhereInput = {};
    if (query.airportIata?.trim()) {
      where.airportIata = query.airportIata.trim().toUpperCase();
    }
    if (query.countryCode?.trim()) {
      where.countryCode = query.countryCode.trim().toUpperCase();
    }
    const search = query.search?.trim();
    if (search) {
      const contains = { contains: search, mode: 'insensitive' as const };
      where.OR = [
        { name: contains },
        { airportIata: contains },
        { airportName: contains },
        { city: contains },
        { contactName: contains },
      ];
    }
    return this.prisma.vipProvider.findMany({
      where,
      orderBy: [{ airportIata: 'asc' }, { name: 'asc' }],
    });
  }

  async create(dto: CreateVipProviderDto): Promise<VipProviderEntity> {
    return this.prisma.vipProvider.create({
      data: {
        name: dto.name.trim(),
        airportIata: dto.airportIata,
        airportName: orNull(dto.airportName),
        city: orNull(dto.city),
        countryCode: dto.countryCode?.trim().toUpperCase() || null,
        contactName: orNull(dto.contactName),
        email: normalizeEmail(dto.email),
        phone: orNull(dto.phone),
        website: orNull(dto.website),
        services: orNull(dto.services),
        notes: orNull(dto.notes),
        active: dto.active ?? true,
      },
    });
  }

  async update(id: string, dto: UpdateVipProviderDto): Promise<VipProviderEntity> {
    await this.findOrThrow(id);
    return this.prisma.vipProvider.update({
      where: { id },
      data: {
        ...(dto.name !== undefined && { name: dto.name.trim() }),
        ...(dto.airportIata !== undefined && { airportIata: dto.airportIata }),
        ...(dto.airportName !== undefined && { airportName: orNull(dto.airportName) }),
        ...(dto.city !== undefined && { city: orNull(dto.city) }),
        ...(dto.countryCode !== undefined && {
          countryCode: dto.countryCode.trim().toUpperCase() || null,
        }),
        ...(dto.contactName !== undefined && { contactName: orNull(dto.contactName) }),
        ...(dto.email !== undefined && { email: normalizeEmail(dto.email) }),
        ...(dto.phone !== undefined && { phone: orNull(dto.phone) }),
        ...(dto.website !== undefined && { website: orNull(dto.website) }),
        ...(dto.services !== undefined && { services: orNull(dto.services) }),
        ...(dto.notes !== undefined && { notes: orNull(dto.notes) }),
        ...(dto.active !== undefined && { active: dto.active }),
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
