import { Injectable } from '@nestjs/common';
import { CompaniesRepository } from '../repositories/companies.repository';
import { parsePagination } from '../utils/pagination.util';

@Injectable()
export class CompaniesService {
  constructor(private readonly companiesRepository: CompaniesRepository) {}

  async create(data: any) {
    return this.companiesRepository.create(data);
  }

  async findAll(page?: unknown, limit?: unknown) {
    const { skip, take } = parsePagination(page, limit, {
      defaultLimit: 100,
      maxLimit: 100,
    });
    return this.companiesRepository.findAll({ skip, take });
  }

  async findOne(id: string) {
    return this.companiesRepository.findById(id);
  }

  async update(id: string, data: any) {
    return this.companiesRepository.update(id, data);
  }

  async remove(id: string) {
    return this.companiesRepository.remove(id);
  }
}
