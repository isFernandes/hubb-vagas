import type { Prisma, User } from '../infra/prisma/generated/client';

export interface PaginationParams {
  skip?: number;
  take?: number;
}

export abstract class UsersRepository {
  abstract create(data: Prisma.UserUncheckedCreateInput): Promise<User>;
  abstract findAll(pagination?: PaginationParams): Promise<User[]>;
  abstract findById(id: string): Promise<User | null>;
  abstract findByAccountId(accountId: string): Promise<User | null>;
  abstract update(
    id: string,
    data: Prisma.UserUncheckedUpdateInput,
  ): Promise<User>;
  abstract remove(id: string): Promise<void>;
}
