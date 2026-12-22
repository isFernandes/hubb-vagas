import { Injectable, Inject, Logger } from '@nestjs/common';
import { PrismaService } from '../infra/prisma/prisma.service';
import { ClientProxy } from '@nestjs/microservices';
import { JobStatus } from '../infra/prisma/generated/client';
import { Redis } from 'ioredis';

@Injectable()
export class StandbyPromotionService {
  private readonly logger = new Logger(StandbyPromotionService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject('RMQ_CLIENT') private readonly client: ClientProxy,
    @Inject('REDIS_CLIENT') private readonly redis: Redis,
  ) {}

  async promoteNextStandby(jobId: string) {
    const job =
      typeof this.prisma.job.findUnique === 'function'
        ? await this.prisma.job.findUnique({
            where: { id: jobId },
            include: { company: { include: { account: true } } },
          })
        : null;

    if (job && job.expiresAt && new Date(job.expiresAt) <= new Date()) {
      this.logger.warn(
        `Job ${jobId} is expired; skipping reopening and standby promotion.`,
      );
      return;
    }

    const standbyCandidates =
      typeof this.prisma.application.findMany === 'function'
        ? await this.prisma.application.findMany({
            where: { jobId, status: 'STANDBY' },
            orderBy: { createdAt: 'asc' },
            include: {
              job: { include: { company: { include: { account: true } } } },
              user: { include: { account: true } },
            },
          })
        : [];

    const nextStandby =
      standbyCandidates.find(
        (app) => !app.user?.account?.status || app.user.account.status === 'ACTIVE',
      ) ||
      (await this.prisma.application.findFirst({
        where: { jobId, status: 'STANDBY' },
        orderBy: { createdAt: 'asc' },
        include: {
          job: { include: { company: { include: { account: true } } } },
          user: { include: { account: true } },
        },
      }));

    const runTransaction =
      typeof (this.prisma as any).$transaction === 'function'
        ? (fn: any) => this.prisma.$transaction(fn)
        : (fn: any) => fn(this.prisma);

    await runTransaction(async (tx: any) => {
      await tx.job.update({
        where: { id: jobId },
        data: { status: JobStatus.PUBLISHED },
      });

      const changedById =
        job?.company?.account_id || nextStandby?.job?.company?.account_id;
      if (changedById && typeof tx.jobStatusHistory?.create === 'function') {
        await tx.jobStatusHistory.create({
          data: {
            jobId,
            status: JobStatus.PUBLISHED,
            changedById,
            reason: 'Vaga reaberta após desistência/no-show',
          },
        });
      }

      if (nextStandby) {
        await tx.application.update({
          where: { id: nextStandby.id },
          data: { status: 'SCREENING' },
        });
      }
    });

    try {
      await this.redis.del(`job:detail:${jobId}`);
      if (typeof (this.redis as any).incr === 'function') {
        await this.redis.incr('job:list:version');
      }
    } catch (e) {
      this.logger.warn(`Failed to invalidate Redis cache for job ${jobId}`, e as any);
    }

    if (nextStandby) {
      this.client.emit('standby_candidate_promoted_to_screening', {
        companyEmail:
          nextStandby.job?.company?.account?.email ||
          job?.company?.account?.email,
        candidateEmail: nextStandby.user?.account?.email,
        jobId,
        jobTitle: nextStandby.job?.title || job?.title,
        applicationId: nextStandby.id,
      });
    }
  }
}
