import { Controller, Inject, Logger, Optional } from '@nestjs/common';
import { TracerService } from '@nestjs/observe';
import {
  Ctx,
  EventPattern,
  Payload,
  ClientProxy,
  RmqContext,
} from '@nestjs/microservices';
import { LockService } from '../infra/redis/lock.service';
import { ackMessage, nackMessage } from '../infra/messaging/rmq-ack.util';
import { JobsRepository } from '../repositories/jobs.repository';
import { JobStatusHistoryRepository } from '../repositories/jobStatusHistory.repository';
import { PrismaService } from '../infra/prisma/prisma.service';
import { hasTimeConflict } from '../utils/time-conflict.util';
import { JobStatus } from '../infra/prisma/generated/client';
import { Redis } from 'ioredis';

@Controller()
export class JobClosureWorker {
  private readonly logger = new Logger(JobClosureWorker.name);

  constructor(
    private readonly lockService: LockService,
    private readonly jobsRepository: JobsRepository,
    private readonly statusHistoryRepository: JobStatusHistoryRepository,
    private readonly prisma: PrismaService,
    @Inject('RMQ_CLIENT') private readonly client: ClientProxy,
    @Inject('REDIS_CLIENT') private readonly redis: Redis,
    @Optional() private readonly tracer?: TracerService,
  ) {}

  private async invalidateCaches(jobId: string) {
    try {
      await this.redis.del(`job:detail:${jobId}`);
      if (typeof (this.redis as any).incr === 'function') {
        await this.redis.incr('job:list:version');
      }
    } catch (e) {
      this.logger.error(
        `[Redis Error] Failed to invalidate cache for job ${jobId}`,
        (e as Error)?.stack,
      );
    }
  }

  private async requeueWithBackoff(context?: RmqContext, reason?: string) {
    const rawMsg = context?.getMessage?.() as
      | { properties?: { headers?: Record<string, unknown> } }
      | undefined;
    const retryCount = Number(
      rawMsg?.properties?.headers?.['x-retry-count'] ?? 0,
    );

    if (retryCount >= 5) {
      this.logger.error(
        `[JobClosureWorker] Max lock retries reached (${retryCount}). Sending to DLQ. ${reason || ''}`,
      );
      nackMessage(context, false);
      return;
    }

    if (!process.env.VITEST) {
      const delayMs = 400 + Math.floor(Math.random() * 400);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }

    this.logger.warn(
      `[JobClosureWorker] ${reason || 'Lock contention'}. Requeuing (attempt ${retryCount + 1}).`,
    );
    nackMessage(context, true);
  }

  @EventPattern('application_approved')
  async handleApplicationApproved(
    @Payload() data: { jobId: string; appId: string; companyId: string },
    @Ctx() context?: RmqContext,
  ) {
    const { jobId, appId } = data;
    const jobLockKey = `job-lock:${jobId}`;
    let userLockKey: string | null = null;

    const jobLockToken = await this.lockService.acquireLock(jobLockKey, 30);
    if (!jobLockToken) {
      this.tracer
        ?.counter('hubb.jobs.lock_contention', {
          description: 'Redis distributed lock contentions while closing jobs',
        })
        .increment();
      await this.requeueWithBackoff(context, `Job ${jobId} is already locked`);
      return;
    }

    let userLockToken: string | null = null;

    try {
      const runLocked = async (span?: {
        addTags: (tags: Record<string, string | number | boolean>) => unknown;
      }) => {
        span?.addTags({ jobId, appId });
        const job = await this.jobsRepository.findById(jobId);
      if (!job || job.status !== JobStatus.PUBLISHED) {
        ackMessage(context);
        return;
      }

      const targetApp = await this.prisma.application.findUnique({
        where: { id: appId },
        include: { user: { include: { account: true } } },
      });

      if (!targetApp) {
        this.logger.warn(`[JobClosureWorker] Application ${appId} not found.`);
        ackMessage(context);
        return;
      }

      // Idempotency guard: do not re-process already handled applications
      if (
        targetApp.status !== 'APPLIED' &&
        targetApp.status !== 'SCREENING'
      ) {
        this.logger.log(
          `[JobClosureWorker] Application ${appId} already has status ${targetApp.status}. Skipping.`,
        );
        ackMessage(context);
        return;
      }

      // Acquire candidate-level lock to prevent cross-job schedule race condition
      userLockKey = `user-lock:${targetApp.userId}`;
      userLockToken = await this.lockService.acquireLock(userLockKey, 30);
      if (!userLockToken) {
        this.tracer
          ?.counter('hubb.jobs.lock_contention', {
            description: 'Redis distributed lock contentions while closing jobs',
          })
          .increment();
        await this.requeueWithBackoff(
          context,
          `User ${targetApp.userId} is currently locked`,
        );
        return;
      }

      // Check if candidate already has an overlapping APPROVED application
      if (job.executionDate && job.durationHours) {
        const targetStart = new Date(job.executionDate).getTime();
        const targetEnd = targetStart + job.durationHours * 60 * 60 * 1000;

        const overlappingApps = await this.prisma.application.findMany({
          where: {
            userId: targetApp.userId,
            status: 'APPROVED',
            id: { not: appId },
            job: {
              executionDate: { not: null },
              durationHours: { not: null },
            },
          },
          include: { job: true },
        });

        let hasConflict = false;
        for (const app of overlappingApps) {
          if (!app.job.executionDate || !app.job.durationHours) continue;
          const appStart = new Date(app.job.executionDate).getTime();
          const appEnd = appStart + app.job.durationHours * 60 * 60 * 1000;

          if (hasTimeConflict(targetStart, targetEnd, appStart, appEnd)) {
            hasConflict = true;
            break;
          }
        }

        if (hasConflict) {
          await this.prisma.application.update({
            where: { id: appId },
            data: { status: 'REJECTED' },
          });
          if (typeof this.prisma.transaction?.updateMany === 'function') {
            await this.prisma.transaction.updateMany({
              where: { jobId, applicationId: appId, status: 'APPROVED' },
              data: { status: 'DISPUTED' },
            });
          }
          this.client.emit('application_conflict_refund_required', {
            jobId,
            appId,
            companyId: data.companyId,
          });
          this.tracer
            ?.counter('hubb.applications.conflict_rejected', {
              description: 'Applications rejected due to schedule conflict',
            })
            .increment();
          await this.invalidateCaches(jobId);
          this.logger.warn(
            `[JobClosureWorker] Application ${appId} was rejected due to an overlapping APPROVED job. Transaction flagged DISPUTED for refund review.`,
          );
          ackMessage(context);
          return;
        }
      }

      const approvedCount = await this.prisma.application.count({
        where: { jobId, status: 'APPROVED' },
      });

      const isFullyStaffed = approvedCount + 1 >= job.positionsAvailable;

      if (isFullyStaffed) {
        const appsToReject = await this.prisma.application.findMany({
          where: {
            jobId,
            id: { not: appId },
            status: { in: ['APPLIED', 'SCREENING'] },
          },
          include: { user: { include: { account: true } } },
        });

        const nextStatus = job.enableStandby ? 'STANDBY' : 'REJECTED';
        const company = await this.prisma.company.findUnique({
          where: { id: data.companyId },
          include: { account: true },
        });

        const runTransaction =
          typeof (this.prisma as any).$transaction === 'function'
            ? (fn: any) => this.prisma.$transaction(fn)
            : (fn: any) => fn(this.prisma);

        await runTransaction(async (tx: any) => {
          await tx.job.update({
            where: { id: jobId },
            data: { status: JobStatus.CLOSED_HIRED },
          });

          await tx.application.update({
            where: { id: appId },
            data: { status: 'APPROVED' },
          });

          await tx.application.updateMany({
            where: {
              jobId,
              id: { not: appId },
              status: { in: ['APPLIED', 'SCREENING'] },
            },
            data: { status: nextStatus },
          });

          if (company) {
            await tx.jobStatusHistory.create({
              data: {
                jobId,
                status: JobStatus.CLOSED_HIRED,
                changedById: company.account_id,
                reason: 'Fechado automaticamente por aprovação de candidato',
              },
            });
          }
        });

        if (!job.enableStandby) {
          for (const app of appsToReject) {
            this.client.emit('application_rejected', {
              email: app.user?.account?.email,
              jobTitle: job.title,
              companyName: company?.name || job.company?.name || '',
              reason: 'FILLED',
            });
          }
        }

        this.client.emit('job_closed', {
          jobId,
          jobTitle: job.title,
          companyEmail: company?.account?.email || job.company?.account?.email,
          hiredAppId: appId,
          hiredCandidateEmail: targetApp.user?.account?.email,
          reason: 'HIRED',
        });

        await this.invalidateCaches(jobId);
        this.tracer
          ?.counter('hubb.jobs.closed_hired', {
            description: 'Jobs closed by hiring a qualified candidate',
          })
          .increment();
        this.logger.log(`[JobClosureWorker] Job ${jobId} successfully closed.`);
      } else {
        await this.prisma.application.update({
          where: { id: appId },
          data: { status: 'APPROVED' },
        });
        await this.invalidateCaches(jobId);
        this.logger.log(
          `[JobClosureWorker] Application ${appId} approved. Job ${jobId} remains PUBLISHED.`,
        );
      }

      // Automatic rejection of overlapping pending/standby gigs
      if (job.executionDate && job.durationHours) {
        const targetStart = new Date(job.executionDate).getTime();
        const targetEnd = targetStart + job.durationHours * 60 * 60 * 1000;

        const otherPendingApps = await this.prisma.application.findMany({
          where: {
            userId: targetApp.userId,
            id: { not: appId },
            status: { in: ['APPLIED', 'SCREENING', 'STANDBY'] },
            job: {
              executionDate: { not: null },
              durationHours: { not: null },
            },
          },
          include: {
            job: { include: { company: true } },
            user: { include: { account: true } },
          },
        });

        const appsToCancel: any[] = [];
        for (const app of otherPendingApps) {
          if (!app.job.executionDate || !app.job.durationHours) continue;
          const appStart = new Date(app.job.executionDate).getTime();
          const appEnd = appStart + app.job.durationHours * 60 * 60 * 1000;

          if (hasTimeConflict(targetStart, targetEnd, appStart, appEnd)) {
            appsToCancel.push(app);
          }
        }

        if (appsToCancel.length > 0) {
          await this.prisma.application.updateMany({
            where: { id: { in: appsToCancel.map((a) => a.id) } },
            data: { status: 'REJECTED' },
          });

          const affectedJobIds = new Set<string>();
          for (const app of appsToCancel) {
            affectedJobIds.add(app.jobId);
            this.client.emit('application_rejected', {
              email: app.user?.account?.email,
              jobTitle: app.job.title,
              companyName: app.job.company?.name || 'Empresa',
              reason: 'CONFLICT',
            });
            this.logger.log(
              `[JobClosureWorker] Overlapping application ${app.id} for job ${app.jobId} was rejected automatically.`,
            );
          }

          for (const affectedJobId of affectedJobIds) {
            await this.invalidateCaches(affectedJobId);
          }
        }
      }
        ackMessage(context);
      };

      if (this.tracer) {
        await this.tracer.createSpan('jobs.distributed_lock.close', runLocked);
      } else {
        await runLocked();
      }
    } catch (e) {
      this.logger.error(
        `[JobClosureWorker] Error closing job ${jobId}`,
        (e as Error)?.stack,
      );
      nackMessage(context, false);
      throw e;
    } finally {
      if (userLockKey && userLockToken) {
        await this.lockService.releaseLock(userLockKey, userLockToken);
      }
      await this.lockService.releaseLock(jobLockKey, jobLockToken);
    }
  }
}
