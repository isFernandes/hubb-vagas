import { Injectable, Inject, Logger, Optional } from '@nestjs/common';
import { TracerService } from '@nestjs/observe';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ClientProxy } from '@nestjs/microservices';
import { Redis } from 'ioredis';
import { PrismaService } from '../infra/prisma/prisma.service';
import { LockService } from '../infra/redis/lock.service';
import { JobStatus } from '../infra/prisma/generated/client';

@Injectable()
export class JobExpirationWorker {
  private readonly logger = new Logger(JobExpirationWorker.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject('RMQ_CLIENT') private readonly client: ClientProxy,
    @Inject('REDIS_CLIENT') private readonly redis: Redis,
    @Optional() private readonly lockService?: LockService,
    @Optional() private readonly tracer?: TracerService,
  ) {}

  @Cron(CronExpression.EVERY_5_MINUTES)
  async expireJobs(): Promise<number> {
    const lockKey = 'cron:expire-jobs';
    const lockToken = this.lockService
      ? await this.lockService.acquireLock(lockKey, 60)
      : 'no-lock-service';

    if (!lockToken) {
      this.logger.log(
        '[JobExpirationWorker] Another instance holds cron:expire-jobs lock. Skipping.',
      );
      return 0;
    }

    try {
      const expiredJobs = await this.prisma.job.findMany({
        where: {
          status: JobStatus.PUBLISHED,
          expiresAt: { lte: new Date() },
        },
        take: 100,
        include: {
          company: {
            include: {
              account: { select: { id: true, email: true } },
            },
          },
        },
      });

      if (expiredJobs.length === 0) {
        return 0;
      }

      let closedCount = 0;

      for (const job of expiredJobs) {
        try {
          const transitioned = await this.prisma.$transaction(async (tx) => {
            if (typeof tx.job.updateMany === 'function') {
              const updated = await tx.job.updateMany({
                where: { id: job.id, status: JobStatus.PUBLISHED },
                data: { status: JobStatus.CLOSED_EXPIRED },
              });
              if (updated.count !== 1) {
                return false;
              }
            } else {
              await tx.job.update({
                where: { id: job.id },
                data: { status: JobStatus.CLOSED_EXPIRED },
              });
            }

            await tx.jobStatusHistory.create({
              data: {
                jobId: job.id,
                status: JobStatus.CLOSED_EXPIRED,
                changedById: job.company.account_id,
                reason: 'Fechamento automático por expiração de prazo',
              },
            });

            return true;
          });

          if (!transitioned) {
            continue;
          }

          try {
            await this.redis.del(`job:detail:${job.id}`);
            await this.redis.incr('job:list:version');
          } catch (redisErr) {
            this.logger.warn(
              `Failed to invalidate cache for expired job ${job.id}`,
              redisErr as any,
            );
          }

          this.client.emit('job_closed', {
            jobId: job.id,
            jobTitle: job.title,
            companyEmail: job.company.account.email,
            reason: 'EXPIRED',
          });

          closedCount += 1;
        } catch (err) {
          this.logger.error(
            `Failed to expire job ${job.id}`,
            (err as Error)?.stack,
          );
        }
      }

      if (closedCount > 0) {
        this.tracer
          ?.counter('hubb.jobs.closed_expired', {
            description: 'Jobs closed automatically by expiration',
          })
          .increment(closedCount);
      }
      this.logger.log(`Expired ${closedCount} job(s).`);
      return closedCount;
    } finally {
      if (this.lockService && lockToken !== 'no-lock-service') {
        await this.lockService.releaseLock(lockKey, lockToken);
      }
    }
  }
}
