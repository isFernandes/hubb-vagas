import { Test, TestingModule } from '@nestjs/testing';
import { JobsController } from './jobs.controller';
import { JobsService } from './jobs.service';
import { JobsRepository } from '../repositories/jobs.repository';
import { JobStatusHistoryRepository } from '../repositories/jobStatusHistory.repository';
import { Role } from '../decorators/role.enum';
import { JobStatus } from '../infra/prisma/generated/client';

describe('JobsController', () => {
  let controller: JobsController;

  const mockJobsRepository = {
    create: jest.fn(),
    findAll: jest.fn(),
    findById: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
  };

  const mockJobStatusHistoryRepository = {
    create: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [JobsController],
      providers: [
        {
          provide: JobsService,
          useValue: {
            create: jest.fn(),
            findAll: jest.fn(),
            findOne: jest.fn(),
            update: jest.fn(),
            remove: jest.fn(),
          },
        },
        {
          provide: JobsRepository,
          useValue: mockJobsRepository,
        },
        {
          provide: JobStatusHistoryRepository,
          useValue: mockJobStatusHistoryRepository,
        },
      ],
    }).compile();

    controller = module.get<JobsController>(JobsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should force PUBLISHED status when a company queries jobs without its own companyId', async () => {
    const jobsService = (controller as any).jobsService;
    await controller.findAll(
      undefined,
      undefined,
      'other-company',
      undefined,
      undefined,
      undefined,
      undefined,
      { user: { role: Role.Company, profileId: 'my-company' } },
    );

    expect(jobsService.findAll).toHaveBeenCalledWith(
      expect.objectContaining({
        companyId: 'other-company',
        status: JobStatus.PUBLISHED,
      }),
    );
  });

  it('should allow a company to see non-PUBLISHED statuses for its own companyId', async () => {
    const jobsService = (controller as any).jobsService;
    await controller.findAll(
      undefined,
      undefined,
      'my-company',
      undefined,
      undefined,
      undefined,
      undefined,
      { user: { role: Role.Company, profileId: 'my-company' } },
    );

    expect(jobsService.findAll).toHaveBeenCalledWith(
      expect.objectContaining({
        companyId: 'my-company',
        status: undefined,
      }),
    );
  });
});
