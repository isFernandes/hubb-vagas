import { describe, it, expect, vi, beforeEach } from 'vitest';
import { JobExpirationWorker } from './job-expiration.worker';
import { JobStatus } from '../infra/prisma/generated/client';

describe('JobExpirationWorker', () => {
  let worker: JobExpirationWorker;
  let prisma: any;
  let rmqClient: any;
  let redis: any;

  beforeEach(() => {
    prisma = {
      $transaction: vi.fn(async (fn: any) => fn(prisma)),
      job: {
        findMany: vi.fn(),
        update: vi.fn(),
      },
      jobStatusHistory: {
        create: vi.fn(),
      },
    };
    rmqClient = { emit: vi.fn() };
    redis = { del: vi.fn(), incr: vi.fn() };
    worker = new JobExpirationWorker(prisma, rmqClient, redis);
  });

  it('should return 0 when no jobs are expired', async () => {
    prisma.job.findMany.mockResolvedValue([]);
    const count = await worker.expireJobs();
    expect(count).toBe(0);
    expect(rmqClient.emit).not.toHaveBeenCalled();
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
    expect(prisma.job.update).toHaveBeenCalledWith({
      where: { id: 'job-exp-1' },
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
});
