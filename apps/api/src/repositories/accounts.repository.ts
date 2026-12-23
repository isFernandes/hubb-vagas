import type { Account, Prisma } from '../infra/prisma/generated/client';

export interface CreateUserAccountInput {
  email: string;
  password: string;
  name: string;
  cpf?: string;
  bio?: string;
}

export interface CreateCompanyAccountInput {
  email: string;
  password: string;
  name: string;
  cnpj: string;
  contact: string;
}

export abstract class AccountsRepository {
  abstract create(data: Prisma.AccountUncheckedCreateInput): Promise<Account>;
  abstract createUserAccount(data: CreateUserAccountInput): Promise<Account>;
  abstract createCompanyAccount(
    data: CreateCompanyAccountInput,
  ): Promise<Account>;
  abstract findAll(pagination?: {
    skip?: number;
    take?: number;
  }): Promise<Account[]>;
  abstract findById(id: string): Promise<Account | null>;
  abstract findByEmail(email: string): Promise<Account | null>;
  abstract update(
    id: string,
    data: Prisma.AccountUncheckedUpdateInput,
  ): Promise<Account>;
  abstract remove(id: string): Promise<void>;
}
