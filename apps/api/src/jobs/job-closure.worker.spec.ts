import { JobClosureWorker } from './job-closure.worker';
import { LockService } from '../infra/redis/lock.service';
import { JobsRepository } from '../repositories/jobs.repository';
import { JobStatusHistoryRepository } from '../repositories/jobStatusHistory.repository';
import { JobStatus } from '../infra/prisma/generated/client';

describe('JobClosureWorker', () => {
  let worker: JobClosureWorker;
  let lockService: jest.Mocked<LockService>;
  let jobsRepository: jest.Mocked<JobsRepository>;
  let statusHistoryRepository: jest.Mocked<JobStatusHistoryRepository>;
  let prisma: any;
  let rmqClient: any;
  let redis: any;

  beforeEach(async () => {
    lockService = {
      acquireLock: jest.fn().mockResolvedValue('lock-token-1'),
      releaseLock: jest.fn().mockResolvedValue(undefined),
    } as any;

    jobsRepository = {
      findById: jest.fn(),
      update: jest.fn(),
    } as any;

    statusHistoryRepository = {
      create: jest.fn(),
    };

    prisma = {
      $transaction: jest.fn(async (fn: any) => fn(prisma)),
      application: {
        count: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn().mockResolvedValue({
          id: 'app-1',
          userId: 'user-1',
          status: 'APPLIED',
          jobId: 'job-1',
          user: { account: { email: 'user@example.com' } },
        }),
      },
      job: {
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      company: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'company-1',
          account_id: 'acc-company-1',
          name: 'Acme',
          account: { email: 'company@example.com' },
        }),
      },
      jobStatusHistory: {
        create: jest.fn(),
      },
    };

    rmqClient = {
      emit: jest.fn(),
    };

    redis = {
      del: jest.fn(),
      incr: jest.fn(),
    };

    worker = new JobClosureWorker(
      lockService,
      jobsRepository,
      statusHistoryRepository,
      prisma,
      rmqClient,
      redis,
    );
  });

  it('should keep job PUBLISHED if positionsAvailable is 2 and only 1 is approved', async () => {
    jobsRepository.findById.mockResolvedValue({
      id: 'job-1',
      status: JobStatus.PUBLISHED,
      positionsAvailable: 2,
    } as any);

    prisma.application.count.mockResolvedValue(0);

    await worker.handleApplicationApproved({
      jobId: 'job-1',
      appId: 'app-1',
      companyId: 'company-1',
    });

    expect(prisma.job.update).not.toHaveBeenCalled();
    expect(prisma.application.update).toHaveBeenCalledWith({
      where: { id: 'app-1' },
      data: { status: 'APPROVED' },
    });
    expect(redis.del).toHaveBeenCalledWith('job:detail:job-1');
    expect(redis.incr).toHaveBeenCalledWith('job:list:version');
    expect(lockService.releaseLock).toHaveBeenCalledWith(
      'job-lock:job-1',
      'lock-token-1',
    );
  });

  it('should skip idempotently if application is already APPROVED', async () => {
    jobsRepository.findById.mockResolvedValue({
      id: 'job-1',
      status: JobStatus.PUBLISHED,
      positionsAvailable: 2,
    } as any);
    prisma.application.findUnique.mockResolvedValue({
      id: 'app-1',
      userId: 'user-1',
      status: 'APPROVED',
      jobId: 'job-1',
    });

    await worker.handleApplicationApproved({
      jobId: 'job-1',
      appId: 'app-1',
      companyId: 'company-1',
    });

    expect(prisma.application.update).not.toHaveBeenCalled();
    expect(prisma.job.update).not.toHaveBeenCalled();
  });

  it('should close job atomically when last position is filled and emit job_closed with emails', async () => {
    jobsRepository.findById.mockResolvedValue({
      id: 'job-1',
      title: 'Dev',
      status: JobStatus.PUBLISHED,
      positionsAvailable: 1,
      enableStandby: false,
    } as any);
    prisma.application.count.mockResolvedValue(0);

    await worker.handleApplicationApproved({
      jobId: 'job-1',
      appId: 'app-1',
      companyId: 'company-1',
    });

    expect(prisma.$transaction).toHaveBeenCalled();
    expect(prisma.job.update).toHaveBeenCalledWith({
      where: { id: 'job-1' },
      data: { status: JobStatus.CLOSED_HIRED },
    });
    expect(rmqClient.emit).toHaveBeenCalledWith(
      'job_closed',
      expect.objectContaining({
        jobId: 'job-1',
        companyEmail: 'company@example.com',
        hiredCandidateEmail: 'user@example.com',
        reason: 'HIRED',
      }),
    );
  });
});
