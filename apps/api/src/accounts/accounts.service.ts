import {
  Injectable,
  Inject,
  ConflictException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { CreateAccountDto } from './dto/create-account.dto';
import { UpdateAccountDto } from './dto/update-account.dto';
import { AccountsRepository } from '../repositories/accounts.repository';
import { AuthService } from 'src/auth/auth.service';
import { ClientProxy } from '@nestjs/microservices';
import * as bcrypt from 'bcrypt';
import { parsePagination } from '../utils/pagination.util';

@Injectable()
export class AccountsService {
  constructor(
    private readonly accountsRepository: AccountsRepository,
    private readonly authService: AuthService,
    @Inject('ACCOUNTS_SERVICE') private readonly client: ClientProxy,
  ) {}

  private sanitizeAccount(account: any) {
    if (!account) return account;
    const { password: _password, ...safeAccount } = account;
    return safeAccount;
  }

  async create(createAccountDto: CreateAccountDto) {
    const { email, password, role, name, bio, cnpj, contact, cpf } =
      createAccountDto;

    const existingAccount = await this.accountsRepository.findByEmail(email);
    if (existingAccount) {
      throw new ConflictException('Este e-mail já está em uso.');
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    let account;

    if (role === 'USER') {
      account = await this.accountsRepository.createUserAccount({
        email,
        password: hashedPassword,
        name,
        cpf,
        bio,
      });
    } else if (role === 'COMPANY') {
      account = await this.accountsRepository.createCompanyAccount({
        email,
        password: hashedPassword,
        name,
        cnpj: cnpj ?? '',
        contact: contact ?? '',
      });
    } else {
      account = await this.accountsRepository.create({
        email,
        password: hashedPassword,
        role,
      });
      this.client.emit('account_created', {
        role,
        account_id: account.id,
        profileData: { name },
      });
    }

    return this.sanitizeAccount(account);
  }

  async findAll(page?: unknown, limit?: unknown) {
    const { skip, take } = parsePagination(page, limit, {
      defaultLimit: 100,
      maxLimit: 100,
    });
    const accounts = await this.accountsRepository.findAll({ skip, take });
    return accounts.map((account) => this.sanitizeAccount(account));
  }

  async findOne(id: string) {
    const account = await this.accountsRepository.findById(id);
    return this.sanitizeAccount(account);
  }

  async update(id: string, updateAccountDto: UpdateAccountDto) {
    const dataToUpdate: any = { ...updateAccountDto };
    if (updateAccountDto.password) {
      dataToUpdate.password = await bcrypt.hash(updateAccountDto.password, 10);
    }

    const updated = await this.accountsRepository.update(id, dataToUpdate);

    if (updateAccountDto.password) {
      await this.authService.revokeAllUserSessions(id);
    }

    return this.sanitizeAccount(updated);
  }

  async updatePassword(id: string, updatePasswordDto: any) {
    const { currentPassword, newPassword } = updatePasswordDto;
    const account = await this.accountsRepository.findById(id);
    if (!account) {
      throw new NotFoundException('Conta não encontrada');
    }

    const isPasswordValid = await bcrypt.compare(
      currentPassword,
      account.password,
    );
    if (!isPasswordValid) {
      throw new UnauthorizedException('Senha atual incorreta');
    }

    const hashedNewPassword = await bcrypt.hash(newPassword, 10);
    await this.accountsRepository.update(id, { password: hashedNewPassword });
    await this.authService.revokeAllUserSessions(id);

    return { message: 'Senha atualizada com sucesso.' };
  }

  async remove(id: string) {
    return this.accountsRepository.remove(id);
  }
}
