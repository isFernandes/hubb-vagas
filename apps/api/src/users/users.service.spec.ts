import { Test, TestingModule } from '@nestjs/testing';
import { UsersService } from './users.service';
import { UsersRepository } from '../repositories/users.repository';
import { PrismaService } from '../infra/prisma/prisma.service';

describe('UsersService', () => {
  let service: UsersService;
  let mockPrismaService: any;
  let mockRmqClient: any;

  const mockUsersRepository = {
    create: jest.fn(),
    findAll: jest.fn(),
    findById: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
    findByAccountId: jest.fn(),
  };

  beforeEach(async () => {
    mockPrismaService = {
      account: {
        update: jest.fn(),
      },
    };

    mockRmqClient = {
      emit: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        {
          provide: UsersRepository,
          useValue: mockUsersRepository,
        },
        {
          provide: PrismaService,
          useValue: mockPrismaService,
        },
        {
          provide: 'RMQ_CLIENT',
          useValue: mockRmqClient,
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
      const userId = 'user-123';
      mockPrismaService.account.update.mockResolvedValue({
        id: userId,
        status: 'SUSPENDED',
      });

      await service.requestAccountDeletion(userId);

      expect(mockPrismaService.account.update).toHaveBeenCalledWith({
        where: { id: userId },
        data: { status: 'SUSPENDED' },
      });
      expect(mockRmqClient.emit).toHaveBeenCalledWith(
        'user_deletion_requested',
        { userId },
      );
    });
  });
});

