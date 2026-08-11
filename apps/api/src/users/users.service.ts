import { Injectable, Inject } from '@nestjs/common';
import { UsersRepository } from '../repositories/users.repository';
import { PrismaService } from '../infra/prisma/prisma.service';
import { ClientProxy } from '@nestjs/microservices';

@Injectable()
export class UsersService {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly prisma: PrismaService,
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

  async requestAccountDeletion(userId: string) {
    await this.prisma.account.update({
      where: { id: userId },
      data: { status: 'SUSPENDED' },
    });
    this.client.emit('user_deletion_requested', { userId });
  }
}

