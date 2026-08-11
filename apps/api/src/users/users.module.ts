import { Module } from '@nestjs/common';
import { UsersService } from './users.service';
import { UsersController } from './users.controller';
import { UsersRepository } from 'src/repositories/users.repository';
import { PrismaUsersRepository } from '../infra/prisma/prisma-repository/prismaUsers.repository';
import { AccountsRepository } from 'src/repositories/accounts.repository';
import { PrismaAccountsRepository } from '../infra/prisma/prisma-repository/prismaAccounts.repository';
import { MessagingModule } from '../infra/messaging/messaging.module';
import { LgpdDeletionWorker } from './lgpd-deletion.worker';

@Module({
  imports: [MessagingModule],
  controllers: [UsersController, LgpdDeletionWorker],
  providers: [
    UsersService,
    { provide: UsersRepository, useClass: PrismaUsersRepository },
    { provide: AccountsRepository, useClass: PrismaAccountsRepository },
  ],
  exports: [UsersService],
})
export class UsersModule {}

