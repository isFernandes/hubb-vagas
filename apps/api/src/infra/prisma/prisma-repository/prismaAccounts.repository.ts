import { Injectable } from '@nestjs/common';
import type { Account, Prisma } from '../generated/client';
import {
  AccountsRepository,
  type CreateCompanyAccountInput,
  type CreateUserAccountInput,
} from 'src/repositories/accounts.repository';
import { PrismaService } from '../prisma.service';

@Injectable()
export class PrismaAccountsRepository implements AccountsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(data: Prisma.AccountUncheckedCreateInput): Promise<Account> {
    return this.prisma.account.create({ data });
  }

  async createUserAccount(data: CreateUserAccountInput): Promise<Account> {
    return this.prisma.account.create({
      data: {
        email: data.email,
        password: data.password,
        role: 'USER',
        user: {
          create: {
            name: data.name,
            cpf: data.cpf,
            bio: data.bio,
          },
        },
      },
    });
  }

  async createCompanyAccount(
    data: CreateCompanyAccountInput,
  ): Promise<Account> {
    return this.prisma.account.create({
      data: {
        email: data.email,
        password: data.password,
        role: 'COMPANY',
        company: {
          create: {
            name: data.name,
            cnpj: data.cnpj,
            contact: data.contact,
          },
        },
      },
    });
  }

  async findAll(pagination?: {
    skip?: number;
    take?: number;
  }): Promise<Account[]> {
    return this.prisma.account.findMany({
      ...(pagination?.skip !== undefined ? { skip: pagination.skip } : {}),
      ...(pagination?.take !== undefined ? { take: pagination.take } : {}),
    });
  }

  async findById(id: string): Promise<Account | null> {
    return this.prisma.account.findUnique({ where: { id } });
  }

  async findByEmail(email: string): Promise<Account | null> {
    return this.prisma.account.findUnique({ where: { email } });
  }

  async update(
    id: string,
    data: Prisma.AccountUncheckedUpdateInput,
  ): Promise<Account> {
    return this.prisma.account.update({ where: { id }, data });
  }

  async remove(id: string): Promise<void> {
    await this.prisma.account.delete({ where: { id } });
  }
}
