import type { Company, Prisma } from '../infra/prisma/generated/client';

export interface PaginationParams {
  skip?: number;
  take?: number;
}

export abstract class CompaniesRepository {
  abstract create(data: Prisma.CompanyUncheckedCreateInput): Promise<Company>;
  abstract findAll(pagination?: PaginationParams): Promise<Company[]>;
  abstract findById(id: string): Promise<Company | null>;
  abstract update(
    id: string,
    data: Prisma.CompanyUncheckedUpdateInput,
  ): Promise<Company>;
  abstract remove(id: string): Promise<void>;
}
