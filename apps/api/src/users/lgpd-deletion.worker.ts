import { Controller, Inject, Logger } from '@nestjs/common';
import { Ctx, EventPattern, Payload, RmqContext } from '@nestjs/microservices';
import { UsersRepository } from '../repositories/users.repository';
import { AccountsRepository } from '../repositories/accounts.repository';
import { AccountStatus } from '../infra/prisma/generated/client';
import { Redis } from 'ioredis';
import { ackMessage, nackMessage } from '../infra/messaging/rmq-ack.util';

@Controller()
export class LgpdDeletionWorker {
  private readonly logger = new Logger(LgpdDeletionWorker.name);

  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly accountsRepository: AccountsRepository,
    @Inject('REDIS_CLIENT') private readonly redis: Redis,
  ) {}

  private async revokeUserSessions(accountId: string) {
    const pattern = `user:sessions:${accountId}:*`;
    let keys: string[] = [];

    if (typeof this.redis.scan === 'function') {
      let cursor = '0';
      do {
        const [nextCursor, matchedKeys] = await this.redis.scan(
          cursor,
          'MATCH',
          pattern,
          'COUNT',
          100,
        );
        cursor = nextCursor;
        if (matchedKeys?.length) {
          keys.push(...matchedKeys);
        }
      } while (cursor !== '0');
      keys = Array.from(new Set(keys));
    } else if (typeof this.redis.keys === 'function') {
      keys = await this.redis.keys(pattern);
    }

    if (keys.length > 0) {
      await this.redis.del(...keys);
    }
  }

  @EventPattern('user_deletion_requested')
  async handleDeletionRequest(
    @Payload() data: { accountId: string },
    @Ctx() context?: RmqContext,
  ) {
    const { accountId } = data;

    try {
      const user = await this.usersRepository.findByAccountId(accountId);
      if (!user) {
        this.logger.warn(
          `[LgpdDeletionWorker] User with account ${accountId} not found.`,
        );
        ackMessage(context);
        return;
      }

      if (user.name !== 'Usuário Anonimizado') {
        await this.usersRepository.update(user.id, {
          name: 'Usuário Anonimizado',
          cpf: null,
          avatarUrl: null,
          bio: null,
          latitude: null,
          longitude: null,
        });
      }

      await this.accountsRepository.update(accountId, {
        email: `anonymous-${user.id}@hubbvagas.com`,
        password: 'ANONYMIZED_PASSWORD_HASH',
        status: AccountStatus.BANNED,
      });

      await this.revokeUserSessions(accountId);

      this.logger.log(
        `[LgpdDeletionWorker] User ${user.id} anonymized successfully.`,
      );
      ackMessage(context);
    } catch (error: any) {
      this.logger.error(
        `[LgpdDeletionWorker] Failed to anonymize user with account ${accountId}:`,
        error?.stack,
      );
      nackMessage(context, false);
      throw error;
    }
  }
}
