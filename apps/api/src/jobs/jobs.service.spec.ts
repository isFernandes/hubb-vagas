import { Test, TestingModule } from '@nestjs/testing';
import { JobsService } from './jobs.service';
import { JobsRepository } from '../repositories/jobs.repository';
import { JobStatusHistoryRepository } from '../repositories/jobStatusHistory.repository';
import { JobStatus } from '../infra/prisma/generated/client';
import { PrismaService } from '../infra/prisma/prisma.service';
import {
  ForbiddenException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PaymentsService } from '../payments/payments.service';

describe('JobsService', () => {
  let service: JobsService;
  let repository: jest.Mocked<JobsRepository>;
  let statusHistoryRepository: jest.Mocked<JobStatusHistoryRepository>;
  let prismaService: PrismaService;

  const mockJob = {
    id: 'job-1',
    title: 'Test Job',
    description: 'Description',
    requirements: 'Requirements',
    location: 'Remote',
    contractType: 'CLT',
    expiresAt: new Date(),
    status: JobStatus.DRAFT,
    companyId: 'company-1',
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        JobsService,
        {
          provide: JobsRepository,
          useValue: {
            create: jest.fn(),
            findAll: jest.fn(),
            findById: jest.fn(),
            update: jest.fn(),
            remove: jest.fn(),
          },
        },
        {
          provide: JobStatusHistoryRepository,
          useValue: {
            create: jest.fn(),
          },
        },
        {
          provide: 'RMQ_CLIENT',
          useValue: {
            emit: jest.fn(),
          },
        },
        {
          provide: 'REDIS_CLIENT',
          useValue: {
            get: jest.fn(),
            setex: jest.fn(),
            del: jest.fn().mockResolvedValue(1),
            keys: jest.fn().mockResolvedValue([]),
          },
        },
        {
          provide: PrismaService,
          useValue: {
            application: {
              count: jest.fn(),
            },
            transaction: {
              count: jest.fn().mockResolvedValue(0),
            },
            globalConfig: {
              findFirst: jest
                .fn()
                .mockResolvedValue({ minimumJobPriceCents: 5000 }),
            },
          },
        },
        {
          provide: PaymentsService,
          useValue: {
            createPreference: jest.fn().mockResolvedValue('url'),
          },
        },
      ],
    }).compile();

    service = module.get<JobsService>(JobsService);
    repository = module.get(JobsRepository);
    statusHistoryRepository = module.get(JobStatusHistoryRepository);
    prismaService = module.get(PrismaService);
  });

  it('should create a job with PUBLISHED status and log status history', async () => {
    repository.create.mockResolvedValue(mockJob);
    statusHistoryRepository.create.mockResolvedValue(null as any);
    const data = {
      title: 'Test Job',
      description: 'Description',
      requirements: 'Requirements',
      location: 'Remote',
      contractType: 'CLT',
      expiresAt: new Date().toISOString(),
      positionsAvailable: 2,
    };

    await service.create(data, 'company-1', 'account-1');

    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        ...data,
        companyId: 'company-1',
        status: JobStatus.PUBLISHED,
      }),
    );
    expect(statusHistoryRepository.create).toHaveBeenCalledWith({
      jobId: 'job-1',
      status: JobStatus.PUBLISHED,
      changedById: 'account-1',
      reason: 'Status inicial como PUBLISHED (Criação direta)',
    });
  });

  it('should throw NotFoundException if job not found on update', async () => {
    repository.findById.mockResolvedValue(null);
    await expect(
      service.update('job-1', {}, 'company-1', 'account-1'),
    ).rejects.toThrow(NotFoundException);
  });

  it('should throw ForbiddenException if company does not own the job on update and not admin', async () => {
    repository.findById.mockResolvedValue(mockJob);
    await expect(
      service.update('job-1', {}, 'company-2', 'account-1'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('should update job if user is admin even if not owner', async () => {
    repository.findById.mockResolvedValue(mockJob);
    repository.update.mockResolvedValue({ ...mockJob, title: 'Updated Admin' });

    const result = await service.update(
      'job-1',
      { title: 'Updated Admin' },
      'company-2', // not the owner
      'account-1',
      true, // isAdmin
    );
    expect(repository.update).toHaveBeenCalledWith('job-1', {
      title: 'Updated Admin',
    });
    expect(result.title).toBe('Updated Admin');
  });

  it('should update job if company owns it', async () => {
    repository.findById.mockResolvedValue(mockJob);
    repository.update.mockResolvedValue({ ...mockJob, title: 'Updated' });

    const result = await service.update(
      'job-1',
      { title: 'Updated' },
      'company-1',
      'account-1',
    );
    expect(repository.update).toHaveBeenCalledWith('job-1', {
      title: 'Updated',
    });
    expect(result.title).toBe('Updated');
  });

  it('should log status transition if status changes on update', async () => {
    repository.findById.mockResolvedValue(mockJob);
    repository.update.mockResolvedValue({
      ...mockJob,
      status: JobStatus.PUBLISHED,
    });
    statusHistoryRepository.create.mockResolvedValue(null as any);

    await service.update(
      'job-1',
      { status: JobStatus.PUBLISHED },
      'company-1',
      'account-1',
    );

    expect(statusHistoryRepository.create).toHaveBeenCalledWith({
      jobId: 'job-1',
      status: JobStatus.PUBLISHED,
      changedById: 'account-1',
      reason: 'Alteração de status via PATCH',
    });
  });

  it('should throw ForbiddenException if company does not own the job on remove and not admin', async () => {
    repository.findById.mockResolvedValue(mockJob);
    await expect(service.remove('job-1', 'company-2')).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('should remove job if user is admin even if not owner', async () => {
    repository.findById.mockResolvedValue(mockJob);
    repository.remove.mockResolvedValue(undefined);

    await service.remove('job-1', 'company-2', true);
    expect(repository.remove).toHaveBeenCalledWith('job-1');
  });

  it('should remove job if company owns it', async () => {
    repository.findById.mockResolvedValue(mockJob);
    repository.remove.mockResolvedValue(undefined);

    await service.remove('job-1', 'company-1');
    expect(repository.remove).toHaveBeenCalledWith('job-1');
  });

  it('should throw BadRequestException on update if positionsAvailable is less than approved applications', async () => {
    repository.findById.mockResolvedValue({
      ...mockJob,
      positionsAvailable: 3,
    });
    jest.spyOn(prismaService.application, 'count').mockResolvedValue(2);

    await expect(
      service.update(
        'job-1',
        { positionsAvailable: 1 },
        'company-1',
        'account-1',
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('should block remove when job has linked financial transactions', async () => {
    repository.findById.mockResolvedValue(mockJob);
    jest.spyOn(prismaService.transaction, 'count').mockResolvedValue(1);

    await expect(service.remove('job-1', 'company-1')).rejects.toThrow(
      BadRequestException,
    );
    expect(repository.remove).not.toHaveBeenCalled();
  });

  it('should strip other applicants and transactions in findOne for non-owners', async () => {
    repository.findById.mockResolvedValue({
      ...mockJob,
      status: JobStatus.PUBLISHED,
      transactions: [{ id: 'tx-1', amountCents: 10000 }],
      applications: [
        {
          id: 'app-1',
          userId: 'user-1',
          status: 'APPLIED',
          user: { id: 'user-1', name: 'Alice', cpf: '12345678900' },
        },
        {
          id: 'app-2',
          userId: 'user-2',
          status: 'APPROVED',
          user: { id: 'user-2', name: 'Bob', cpf: '99988877766' },
        },
      ],
    });

    const result = await service.findOne('job-1', {
      id: 'acc-1',
      role: 'USER',
      profileId: 'user-1',
    });

    expect(result.transactions).toBeUndefined();
    expect(result.approvedCount).toBe(1);
    expect(result.applications).toHaveLength(1);
    expect(result.applications[0].userId).toBe('user-1');
    expect(result.applications[0].user.cpf).toBeUndefined();
  });

  it('should strip applicant CPF and coordinates in findOne for job owners', async () => {
    repository.findById.mockResolvedValue({
      ...mockJob,
      status: JobStatus.PUBLISHED,
      transactions: [{ id: 'tx-1', amountCents: 10000 }],
      applications: [
        {
          id: 'app-1',
          userId: 'user-1',
          status: 'APPLIED',
          user: {
            id: 'user-1',
            name: 'Alice',
            cpf: '12345678900',
            latitude: -23.5,
            longitude: -46.6,
          },
        },
      ],
    });

    const result = await service.findOne('job-1', {
      id: 'acc-company',
      role: 'COMPANY',
      profileId: 'company-1',
    });

    expect(result.transactions).toHaveLength(1);
    expect(result.applications).toHaveLength(1);
    expect(result.applications[0].user.cpf).toBeUndefined();
    expect(result.applications[0].user.latitude).toBeUndefined();
    expect(result.applications[0].user.longitude).toBeUndefined();
  });
});
