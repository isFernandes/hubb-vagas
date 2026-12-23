import { describe, it, expect, vi, beforeEach } from 'vitest';
import { JobExpirationWorker } from './job-expiration.worker';
import { JobStatus } from '../infra/prisma/generated/client';

describe('JobExpirationWorker', () => {
  let worker: JobExpirationWorker;
  let prisma: any;
  let rmqClient: any;
  let redis: any;
  let lockService: any;

  beforeEach(() => {
    prisma = {
      $transaction: vi.fn(async (fn: any) => fn(prisma)),
      job: {
        findMany: vi.fn(),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      jobStatusHistory: {
        create: vi.fn(),
      },
    };
    rmqClient = { emit: vi.fn() };
    redis = { del: vi.fn(), incr: vi.fn() };
    lockService = {
      acquireLock: vi.fn().mockResolvedValue('lock-token'),
      releaseLock: vi.fn().mockResolvedValue(undefined),
    };
    worker = new JobExpirationWorker(prisma, rmqClient, redis, lockService);
  });

  it('should skip execution when another instance holds the cron lock', async () => {
    lockService.acquireLock.mockResolvedValue(null);
    const count = await worker.expireJobs();
    expect(count).toBe(0);
    expect(prisma.job.findMany).not.toHaveBeenCalled();
  });

  it('should return 0 when no jobs are expired', async () => {
    prisma.job.findMany.mockResolvedValue([]);
    const count = await worker.expireJobs();
    expect(count).toBe(0);
    expect(rmqClient.emit).not.toHaveBeenCalled();
    expect(lockService.releaseLock).toHaveBeenCalledWith(
      'cron:expire-jobs',
      'lock-token',
    );
  });

  it('should close expired jobs, record history, invalidate cache, and emit job_closed', async () => {
    prisma.job.findMany.mockResolvedValue([
      {
        id: 'job-exp-1',
        title: 'Expired Job',
        company: {
          account_id: 'acc-1',
          account: { id: 'acc-1', email: 'company@example.com' },
        },
      },
    ]);

    const count = await worker.expireJobs();

    expect(count).toBe(1);
    expect(prisma.job.updateMany).toHaveBeenCalledWith({
      where: { id: 'job-exp-1', status: JobStatus.PUBLISHED },
      data: { status: JobStatus.CLOSED_EXPIRED },
    });
    expect(prisma.jobStatusHistory.create).toHaveBeenCalled();
    expect(redis.del).toHaveBeenCalledWith('job:detail:job-exp-1');
    expect(redis.incr).toHaveBeenCalledWith('job:list:version');
    expect(rmqClient.emit).toHaveBeenCalledWith('job_closed', {
      jobId: 'job-exp-1',
      jobTitle: 'Expired Job',
      companyEmail: 'company@example.com',
      reason: 'EXPIRED',
    });
  });

  it('should not emit or record history if job was already closed concurrently', async () => {
    prisma.job.findMany.mockResolvedValue([
      {
        id: 'job-race-1',
        title: 'Race Job',
        company: {
          account_id: 'acc-1',
          account: { id: 'acc-1', email: 'company@example.com' },
        },
      },
    ]);
    prisma.job.updateMany.mockResolvedValue({ count: 0 });

    const count = await worker.expireJobs();

    expect(count).toBe(0);
    expect(prisma.jobStatusHistory.create).not.toHaveBeenCalled();
    expect(rmqClient.emit).not.toHaveBeenCalled();
  });
});
