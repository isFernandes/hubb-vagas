import { Test, TestingModule } from '@nestjs/testing';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { UsersRepository } from '../repositories/users.repository';
import { PrismaService } from '../infra/prisma/prisma.service';
import { AccountsRepository } from '../repositories/accounts.repository';

describe('UsersController', () => {
  let controller: UsersController;
  let usersService: UsersService;

  const mockUsersRepository = {
    create: jest.fn(),
    findAll: jest.fn(),
    findById: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
    findByAccountId: jest.fn(),
  };

  const mockPrismaService = {
    account: {
      update: jest.fn(),
    },
  };

  const mockRmqClient = {
    emit: jest.fn(),
  };

  const mockAccountsRepository = {
    update: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [UsersController],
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
          provide: PrismaService,
          useValue: mockPrismaService,
        },
        {
          provide: 'RMQ_CLIENT',
          useValue: mockRmqClient,
        },
        {
          provide: 'REDIS_CLIENT',
          useValue: {
            scan: jest.fn().mockResolvedValue(['0', []]),
            del: jest.fn().mockResolvedValue(0),
          },
        },
      ],
    }).compile();

    controller = module.get<UsersController>(UsersController);
    usersService = module.get<UsersService>(UsersService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('requestAccountDeletion', () => {
    it('should call usersService.requestAccountDeletion with req.user.id', async () => {
      const spy = jest
        .spyOn(usersService, 'requestAccountDeletion')
        .mockResolvedValue(undefined);
      const req = { user: { id: 'account-123' } };

      await controller.requestAccountDeletion(req);

      expect(spy).toHaveBeenCalledWith('account-123');
    });
  });
});
