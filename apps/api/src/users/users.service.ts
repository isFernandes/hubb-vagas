import {
  Injectable,
  Inject,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { UsersRepository } from '../repositories/users.repository';
import { AccountsRepository } from '../repositories/accounts.repository';
import { ClientProxy } from '@nestjs/microservices';

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly accountsRepository: AccountsRepository,
    @Inject('RMQ_CLIENT') private readonly client: ClientProxy,
  ) {}

  async create(data: any) {
    return this.usersRepository.create(data);
  }

  async findAll() {
    return this.usersRepository.findAll();
  }

  async findOne(id: string) {
    return this.usersRepository.findById(id);
  }

  async update(id: string, data: any) {
    return this.usersRepository.update(id, data);
  }

  async remove(id: string) {
    return this.usersRepository.remove(id);
  }

  async requestAccountDeletion(accountId: string) {
    try {
      await this.accountsRepository.update(accountId, { status: 'SUSPENDED' });
    } catch (error: any) {
      this.logger.error(
        `Failed to suspend account ${accountId} for deletion`,
        error?.stack,
      );
      throw new InternalServerErrorException(
        'Failed to process account deletion request',
      );
    }

    try {
      this.client.emit('user_deletion_requested', { accountId });
    } catch (error: any) {
      this.logger.error(
        `[CRITICAL] Failed to publish deletion event for account ${accountId}. Manual intervention required.`,
        error?.stack,
      );
      throw new InternalServerErrorException(
        'Failed to process account deletion request',
      );
    }
  }
}
