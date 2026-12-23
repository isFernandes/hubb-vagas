import { Injectable } from '@nestjs/common';
import type { Company, Prisma } from '../generated/client';
import {
  CompaniesRepository,
  type PaginationParams,
} from 'src/repositories/companies.repository';
import { PrismaService } from '../prisma.service';

@Injectable()
export class PrismaCompaniesRepository implements CompaniesRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(data: Prisma.CompanyUncheckedCreateInput): Promise<Company> {
    return this.prisma.company.create({ data });
  }

  async findAll(pagination?: PaginationParams): Promise<Company[]> {
    return this.prisma.company.findMany({
      ...(pagination?.skip !== undefined ? { skip: pagination.skip } : {}),
      ...(pagination?.take !== undefined ? { take: pagination.take } : {}),
    });
  }

  async findById(id: string): Promise<Company | null> {
    return this.prisma.company.findUnique({ where: { id } });
  }

  async update(
    id: string,
    data: Prisma.CompanyUncheckedUpdateInput,
  ): Promise<Company> {
    return this.prisma.company.update({ where: { id }, data });
  }

  async remove(id: string): Promise<void> {
    await this.prisma.company.delete({ where: { id } });
  }
}
