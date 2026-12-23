import { Injectable } from '@nestjs/common';
import type { Prisma, User } from '../generated/client';
import {
  type PaginationParams,
  UsersRepository,
} from 'src/repositories/users.repository';
import { PrismaService } from '../prisma.service';

@Injectable()
export class PrismaUsersRepository implements UsersRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(data: Prisma.UserUncheckedCreateInput): Promise<User> {
    return this.prisma.user.create({ data });
  }

  async findAll(pagination?: PaginationParams): Promise<User[]> {
    return this.prisma.user.findMany({
      ...(pagination?.skip !== undefined ? { skip: pagination.skip } : {}),
      ...(pagination?.take !== undefined ? { take: pagination.take } : {}),
    });
  }

  async findById(id: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { id } });
  }

  async findByAccountId(accountId: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { account_id: accountId } });
  }

  async update(
    id: string,
    data: Prisma.UserUncheckedUpdateInput,
  ): Promise<User> {
    return this.prisma.user.update({ where: { id }, data });
  }

  async remove(id: string): Promise<void> {
    await this.prisma.user.delete({ where: { id } });
  }
}
