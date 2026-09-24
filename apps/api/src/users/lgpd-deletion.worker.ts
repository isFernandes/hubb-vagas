import { Controller, Logger } from '@nestjs/common';
import { EventPattern, Payload } from '@nestjs/microservices';
import { UsersRepository } from '../repositories/users.repository';
import { AccountsRepository } from '../repositories/accounts.repository';
import { AccountStatus } from '../infra/prisma/generated/client';

@Controller()
export class LgpdDeletionWorker {
  private readonly logger = new Logger(LgpdDeletionWorker.name);

  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly accountsRepository: AccountsRepository,
  ) {}

  @EventPattern('user_deletion_requested')
  async handleDeletionRequest(@Payload() data: { accountId: string }) {
    const { accountId } = data;

    try {
      const user = await this.usersRepository.findByAccountId(accountId);
      if (!user) {
        this.logger.warn(
          `[LgpdDeletionWorker] User with account ${accountId} not found.`,
        );
        return;
      }

      if (user.name !== 'Usuário Anonimizado') {
        await this.usersRepository.update(user.id, {
          name: 'Usuário Anonimizado',
          cpf: null,
          avatarUrl: null,
          bio: null,
        });
      }

      await this.accountsRepository.update(accountId, {
        email: `anonymous-${user.id}@hubbvagas.com`,
        password: 'ANONYMIZED_PASSWORD_HASH',
        status: AccountStatus.BANNED,
      });

      this.logger.log(
        `[LgpdDeletionWorker] User ${user.id} anonymized successfully.`,
      );
    } catch (error: any) {
      this.logger.error(
        `[LgpdDeletionWorker] Failed to anonymize user with account ${accountId}:`,
        error?.stack,
      );
      throw error;
    }
  }
}
