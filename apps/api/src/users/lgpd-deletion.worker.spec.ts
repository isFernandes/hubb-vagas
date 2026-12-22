import { Test, TestingModule } from '@nestjs/testing';
import { LgpdDeletionWorker } from './lgpd-deletion.worker';
import { UsersRepository } from '../repositories/users.repository';
import { AccountsRepository } from '../repositories/accounts.repository';
import { AccountStatus } from '../infra/prisma/generated/client';

describe('LgpdDeletionWorker', () => {
  let worker: LgpdDeletionWorker;
  let usersRepo: jest.Mocked<UsersRepository>;
  let accountsRepo: jest.Mocked<AccountsRepository>;

  let consoleLogSpy: jest.SpyInstance;
  let consoleWarnSpy: jest.SpyInstance;
  let consoleErrorSpy: jest.SpyInstance;

  beforeAll(() => {
    consoleLogSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
    consoleWarnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterAll(() => {
    consoleLogSpy.mockRestore();
    consoleWarnSpy.mockRestore();
    consoleErrorSpy.mockRestore();
  });

  beforeEach(async () => {
    const usersRepoMock = {
      findById: jest.fn(),
      findByAccountId: jest.fn(),
      update: jest.fn(),
      create: jest.fn(),
      findAll: jest.fn(),
      remove: jest.fn(),
    };

    const accountsRepoMock = {
      update: jest.fn(),
      create: jest.fn(),
      createUserAccount: jest.fn(),
      createCompanyAccount: jest.fn(),
      findAll: jest.fn(),
      findById: jest.fn(),
      findByEmail: jest.fn(),
      remove: jest.fn(),
    };

    const redisMock = {
      scan: jest.fn().mockResolvedValue(['0', []]),
      del: jest.fn().mockResolvedValue(0),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [LgpdDeletionWorker],
      providers: [
        { provide: UsersRepository, useValue: usersRepoMock },
        { provide: AccountsRepository, useValue: accountsRepoMock },
        { provide: 'REDIS_CLIENT', useValue: redisMock },
      ],
    }).compile();

    worker = module.get<LgpdDeletionWorker>(LgpdDeletionWorker);
    usersRepo = module.get(UsersRepository);
    accountsRepo = module.get(AccountsRepository);
  });

  it('should be defined', () => {
    expect(worker).toBeDefined();
  });

  describe('handleDeletionRequest', () => {
    it('should successfully anonymize user and ban account', async () => {
      const mockUser = {
        id: 'user-1',
        account_id: 'acc-1',
        name: 'John Doe',
      };

      usersRepo.findByAccountId.mockResolvedValue(mockUser);
      usersRepo.update.mockResolvedValue({
        ...mockUser,
        name: 'Usuário Anonimizado',
      });
      accountsRepo.update.mockResolvedValue({});

      await worker.handleDeletionRequest({ accountId: 'acc-1' });

      expect(usersRepo.findByAccountId).toHaveBeenCalledWith('acc-1');

      expect(usersRepo.update).toHaveBeenCalledWith('user-1', {
        name: 'Usuário Anonimizado',
        cpf: null,
        avatarUrl: null,
        bio: null,
        latitude: null,
        longitude: null,
      });

      expect(accountsRepo.update).toHaveBeenCalledWith('acc-1', {
        email: 'anonymous-user-1@hubbvagas.com',
        password: 'ANONYMIZED_PASSWORD_HASH',
        status: AccountStatus.BANNED,
      });
    });

    it('should do nothing if user is not found', async () => {
      usersRepo.findByAccountId.mockResolvedValue(null);

      await worker.handleDeletionRequest({ accountId: 'non-existent' });

      expect(usersRepo.findByAccountId).toHaveBeenCalledWith('non-existent');
      expect(usersRepo.update).not.toHaveBeenCalled();
      expect(accountsRepo.update).not.toHaveBeenCalled();
    });

    it('should bypass user update if already anonymized', async () => {
      const mockUser = {
        id: 'user-1',
        account_id: 'acc-1',
        name: 'Usuário Anonimizado',
      };

      usersRepo.findByAccountId.mockResolvedValue(mockUser);
      accountsRepo.update.mockResolvedValue({});

      await worker.handleDeletionRequest({ accountId: 'acc-1' });

      expect(usersRepo.update).not.toHaveBeenCalled();

      expect(accountsRepo.update).toHaveBeenCalledWith('acc-1', {
        email: 'anonymous-user-1@hubbvagas.com',
        password: 'ANONYMIZED_PASSWORD_HASH',
        status: AccountStatus.BANNED,
      });
    });

    it('should propagate errors from repositories', async () => {
      const error = new Error('DB Error');
      usersRepo.findByAccountId.mockRejectedValue(error);

      await expect(
        worker.handleDeletionRequest({ accountId: 'acc-1' }),
      ).rejects.toThrow(error);
    });
  });
});
