import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException, UnauthorizedException } from '@nestjs/common';
import { AccountsService } from './accounts.service';
import { AccountsRepository } from '../repositories/accounts.repository';
import { AuthService } from 'src/auth/auth.service';
import { CreateAccountSchema } from './dto/create-account.dto';
import * as bcrypt from 'bcrypt';

vi.mock('bcrypt', () => ({
  compare: vi.fn(),
  hash: vi.fn().mockResolvedValue('hashed-secret'),
}));

describe('AccountsService', () => {
  let service: AccountsService;

  const mockAccountsRepository = {
    create: jest.fn(),
    createUserAccount: jest.fn(),
    createCompanyAccount: jest.fn(),
    findAll: jest.fn(),
    findById: jest.fn(),
    findByEmail: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
  };
  const mockAuthService = {
    passwordEncripty: jest.fn(),
    revokeAllUserSessions: jest.fn().mockResolvedValue(undefined),
  };
  const mockClientProxy = {
    emit: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AccountsService,
        {
          provide: AccountsRepository,
          useValue: mockAccountsRepository,
        },
        {
          provide: AuthService,
          useValue: mockAuthService,
        },
        {
          provide: 'ACCOUNTS_SERVICE',
          useValue: mockClientProxy,
        },
      ],
    }).compile();

    service = module.get<AccountsService>(AccountsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should never return password hash in findOne', async () => {
    mockAccountsRepository.findById.mockResolvedValue({
      id: 'acc-1',
      email: 'test@example.com',
      password: 'secret-bcrypt-hash',
      role: 'USER',
    });

    const result = await service.findOne('acc-1');
    expect(result).toEqual({
      id: 'acc-1',
      email: 'test@example.com',
      role: 'USER',
    });
    expect(result.password).toBeUndefined();
  });

  it('should throw NotFoundException when updating password of missing account', async () => {
    mockAccountsRepository.findById.mockResolvedValue(null);

    await expect(
      service.updatePassword('missing', {
        currentPassword: 'old',
        newPassword: 'newpassword123',
      }),
    ).rejects.toThrow(NotFoundException);
  });

  it('should throw UnauthorizedException when current password is incorrect', async () => {
    mockAccountsRepository.findById.mockResolvedValue({
      id: 'acc-1',
      password: 'hashed-password',
    });
    (bcrypt.compare as any).mockResolvedValue(false);

    await expect(
      service.updatePassword('acc-1', {
        currentPassword: 'wrong',
        newPassword: 'newpassword123',
      }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('should hash password and revoke sessions on updatePassword', async () => {
    mockAccountsRepository.findById.mockResolvedValue({
      id: 'acc-1',
      password: 'old-hashed-password',
    });
    (bcrypt.compare as any).mockResolvedValue(true);
    mockAccountsRepository.update.mockResolvedValue({
      id: 'acc-1',
      password: 'hashed-secret',
    });

    const result = await service.updatePassword('acc-1', {
      currentPassword: 'old',
      newPassword: 'newpassword123',
    });

    expect(mockAccountsRepository.update).toHaveBeenCalledWith('acc-1', {
      password: 'hashed-secret',
    });
    expect(mockAuthService.revokeAllUserSessions).toHaveBeenCalledWith('acc-1');
    expect((result as any).password).toBeUndefined();
  });

  it('should reject public ADMIN registration in CreateAccountSchema', () => {
    const parsed = CreateAccountSchema.safeParse({
      email: 'evil@example.com',
      password: 'password123',
      role: 'ADMIN',
      name: 'Hacker',
    });

    expect(parsed.success).toBe(false);
  });
});
