import { Test, TestingModule } from '@nestjs/testing';
import { UsersService } from './users.service';
import { UsersRepository } from '../repositories/users.repository';
import { AccountsRepository } from '../repositories/accounts.repository';
import { InternalServerErrorException } from '@nestjs/common';

describe('UsersService', () => {
  let service: UsersService;
  let mockAccountsRepository: any;
  let mockRmqClient: any;
  let mockRedis: any;

  const mockUsersRepository = {
    create: jest.fn(),
    findAll: jest.fn(),
    findById: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
    findByAccountId: jest.fn(),
  };

  beforeEach(async () => {
    mockAccountsRepository = {
      update: jest.fn(),
    };

    mockRmqClient = {
      emit: jest.fn(),
    };

    mockRedis = {
      scan: jest.fn().mockResolvedValue(['0', ['user:sessions:acc-123:jti-1']]),
      del: jest.fn().mockResolvedValue(1),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        {
          provide: UsersRepository,
          useValue: mockUsersRepository,
        },
        {
          provide: AccountsRepository,
          useValue: mockAccountsRepository,
        },
        {
          provide: 'RMQ_CLIENT',
          useValue: mockRmqClient,
        },
        {
          provide: 'REDIS_CLIENT',
          useValue: mockRedis,
        },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('requestAccountDeletion', () => {
    it('should update account status to SUSPENDED and emit user_deletion_requested event', async () => {
      const accountId = 'acc-123';
      mockAccountsRepository.update.mockResolvedValue({
        id: accountId,
        status: 'SUSPENDED',
      });

      await service.requestAccountDeletion(accountId);

      expect(mockAccountsRepository.update).toHaveBeenCalledWith(accountId, {
        status: 'SUSPENDED',
      });
      expect(mockRedis.del).toHaveBeenCalledWith('user:sessions:acc-123:jti-1');
      expect(mockRmqClient.emit).toHaveBeenCalledWith(
        'user_deletion_requested',
        { accountId },
      );
    });

    it('should throw InternalServerErrorException and log error when repository update fails', async () => {
      const accountId = 'acc-123';
      mockAccountsRepository.update.mockRejectedValue(
        new Error('Database error'),
      );

      await expect(service.requestAccountDeletion(accountId)).rejects.toThrow(
        InternalServerErrorException,
      );

      expect(mockAccountsRepository.update).toHaveBeenCalledWith(accountId, {
        status: 'SUSPENDED',
      });
      expect(mockRmqClient.emit).not.toHaveBeenCalled();
    });

    it('should throw InternalServerErrorException when emit fails', async () => {
      const accountId = 'acc-123';
      mockAccountsRepository.update.mockResolvedValue({
        id: accountId,
        status: 'SUSPENDED',
      });
      mockRmqClient.emit.mockImplementation(() => {
        throw new Error('RabbitMQ error');
      });

      await expect(service.requestAccountDeletion(accountId)).rejects.toThrow(
        InternalServerErrorException,
      );
    });
  });
});
