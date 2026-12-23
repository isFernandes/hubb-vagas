import { describe, it, expect, vi, beforeEach } from 'vitest';
import { StandbyPromotionService } from './standby-promotion.service';
import { JobStatus } from '../infra/prisma/generated/client';

describe('StandbyPromotionService', () => {
  let service: StandbyPromotionService;
  let prisma: any;
  let rmqClient: any;
  let redis: any;
  let lockService: any;

  beforeEach(() => {
    prisma = {
      job: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'job-1',
          title: 'Vaga Teste',
          expiresAt: new Date(Date.now() + 86400000),
          company: {
            account_id: 'acc-comp',
            account: { email: 'company@example.com' },
          },
        }),
        update: vi.fn(),
      },
      jobStatusHistory: {
        create: vi.fn(),
      },
      application: {
        findMany: vi.fn().mockResolvedValue([]),
        findFirst: vi.fn(),
        update: vi.fn(),
      },
    };
    rmqClient = {
      emit: vi.fn(),
    };
    redis = {
      del: vi.fn(),
      incr: vi.fn(),
    };
    lockService = {
      acquireLock: vi.fn().mockResolvedValue('lock-token'),
      releaseLock: vi.fn().mockResolvedValue(undefined),
    };
    service = new StandbyPromotionService(prisma, rmqClient, redis, lockService);
  });

  it('should skip promotion if job lock cannot be acquired', async () => {
    lockService.acquireLock.mockResolvedValue(null);
    await service.promoteNextStandby('job-1');
    expect(prisma.job.update).not.toHaveBeenCalled();
  });

  it('should reopen job to PUBLISHED even if no standby candidate exists', async () => {
    await service.promoteNextStandby('job-1');

    expect(prisma.job.update).toHaveBeenCalledWith({
      where: { id: 'job-1' },
      data: { status: JobStatus.PUBLISHED },
    });
    expect(prisma.application.update).not.toHaveBeenCalled();
    expect(rmqClient.emit).not.toHaveBeenCalled();
    expect(redis.del).toHaveBeenCalledWith('job:detail:job-1');
    expect(redis.incr).toHaveBeenCalledWith('job:list:version');
    expect(lockService.releaseLock).toHaveBeenCalledWith(
      'job-lock:job-1',
      'lock-token',
    );
  });

  it('should not reopen expired jobs', async () => {
    prisma.job.findUnique.mockResolvedValue({
      id: 'job-expired',
      expiresAt: new Date(Date.now() - 10000),
    });

    await service.promoteNextStandby('job-expired');

    expect(prisma.job.update).not.toHaveBeenCalled();
  });

  it('should not promote banned or suspended standby candidates', async () => {
    prisma.application.findMany.mockResolvedValue([
      {
        id: 'app-banned',
        user: { account: { status: 'BANNED', email: 'banned@example.com' } },
      },
      {
        id: 'app-suspended',
        user: { account: { status: 'SUSPENDED', email: 'susp@example.com' } },
      },
    ]);

    await service.promoteNextStandby('job-1');

    expect(prisma.application.update).not.toHaveBeenCalled();
    expect(rmqClient.emit).not.toHaveBeenCalled();
  });

  it('should promote the oldest active standby candidate to SCREENING and emit event', async () => {
    prisma.application.findMany.mockResolvedValue([
      {
        id: 'app-banned',
        user: { account: { status: 'BANNED', email: 'banned@example.com' } },
      },
      {
        id: 'app-standby-1',
        jobId: 'job-1',
        status: 'STANDBY',
        user: { account: { status: 'ACTIVE', email: 'cand@example.com' } },
        job: {
          title: 'Vaga Teste',
          company: {
            account_id: 'acc-comp',
            account: { email: 'company@example.com' },
          },
        },
      },
    ]);

    await service.promoteNextStandby('job-1');

    expect(prisma.application.update).toHaveBeenCalledWith({
      where: { id: 'app-standby-1' },
      data: { status: 'SCREENING' },
    });

    expect(rmqClient.emit).toHaveBeenCalledWith(
      'standby_candidate_promoted_to_screening',
      {
        companyEmail: 'company@example.com',
        candidateEmail: 'cand@example.com',
        jobId: 'job-1',
        jobTitle: 'Vaga Teste',
        applicationId: 'app-standby-1',
      },
    );
  });
});
