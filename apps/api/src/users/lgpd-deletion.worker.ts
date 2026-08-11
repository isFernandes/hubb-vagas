import { Controller } from '@nestjs/common';
import { EventPattern, Payload } from '@nestjs/microservices';
import { UsersRepository } from '../repositories/users.repository';
import { AccountsRepository } from '../repositories/accounts.repository';
import { AccountStatus } from '../infra/prisma/generated/client';

@Controller()
export class LgpdDeletionWorker {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly accountsRepository: AccountsRepository,
  ) {}

  @EventPattern('user_deletion_requested')
  async handleDeletionRequest(@Payload() data: { userId: string }) {
    const { userId } = data;
    
    try {
      const user = await this.usersRepository.findById(userId);
      if (!user) {
        console.warn(`[LgpdDeletionWorker] User ${userId} not found.`);
        return;
      }
      
      await this.usersRepository.update(userId, {
        name: 'Usuário Anonimizado',
        cpf: null,
        avatarUrl: null,
        bio: null,
      });

      await this.accountsRepository.update(user.account_id, {
        email: `anonymous-${userId}@hubbvagas.com`,
        password: 'ANONYMIZED_PASSWORD_HASH',
        status: AccountStatus.BANNED
      });
      
      console.log(`[LgpdDeletionWorker] User ${userId} anonymized successfully.`);
    } catch (error) {
      console.error(`[LgpdDeletionWorker] Failed to anonymize user ${userId}:`, error);
      throw error;
    }
  }
}
