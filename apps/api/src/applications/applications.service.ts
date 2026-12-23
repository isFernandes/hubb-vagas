import {
  Injectable,
  BadRequestException,
  NotFoundException,
  Inject,
  Logger,
  Optional,
} from '@nestjs/common';
import { TracerService } from '@nestjs/observe';
import { ApplicationsRepository } from '../repositories/applications.repository';
import { JobsRepository } from '../repositories/jobs.repository';
import { JobStatus } from '../infra/prisma/generated/client';
import { ClientProxy } from '@nestjs/microservices';

import { PrismaService } from '../infra/prisma/prisma.service';
import { hasTimeConflict } from '../utils/time-conflict.util';
import { parsePagination } from '../utils/pagination.util';
import { Redis } from 'ioredis';
import { StandbyPromotionService } from './standby-promotion.service';
import { ForbiddenException } from '@nestjs/common';

@Injectable()
export class ApplicationsService {
  private readonly logger = new Logger(ApplicationsService.name);

  constructor(
    private readonly applicationsRepository: ApplicationsRepository,
    private readonly jobsRepository: JobsRepository,
    private readonly prisma: PrismaService,
    @Inject('RMQ_CLIENT') private readonly client: ClientProxy,
    @Inject('REDIS_CLIENT') private readonly redis: Redis,
    private readonly standbyPromotionService: StandbyPromotionService,
    @Optional() private readonly tracer?: TracerService,
  ) {}

  async apply(jobId: string, userId: string) {
    const run = async (span?: {
      addTags: (tags: Record<string, string | number | boolean>) => unknown;
    }) => {
      span?.addTags({ jobId });
      if (!userId) {
        throw new BadRequestException(
          'Usuário não possui perfil de candidato ativo',
        );
      }

      const job = await this.jobsRepository.findById(jobId);
      if (!job) {
        throw new NotFoundException('Vaga não encontrada');
      }

      if (job.status !== JobStatus.PUBLISHED) {
        throw new BadRequestException(
          'Não é possível candidatar-se a uma vaga que não está publicada',
        );
      }

      if (job.expiresAt && new Date(job.expiresAt) <= new Date()) {
        throw new BadRequestException(
          'Esta vaga já expirou e não aceita mais candidaturas.',
        );
      }

      const existingApplication =
        await this.applicationsRepository.findByUserAndJob(userId, jobId);
      if (existingApplication) {
        throw new BadRequestException('Você já se candidatou a esta vaga');
      }

      if (job.executionDate && job.durationHours) {
        const targetStart = job.executionDate.getTime();
        const targetEnd = targetStart + job.durationHours * 60 * 60 * 1000;

        const overlappingApps = await this.prisma.application.findMany({
          where: {
            userId,
            status: 'APPROVED',
            job: {
              executionDate: { not: null },
              durationHours: { not: null },
            },
          },
          include: { job: true },
        });

        for (const app of overlappingApps) {
          if (!app.job.executionDate || !app.job.durationHours) continue;
          const appStart = app.job.executionDate.getTime();
          const appEnd = appStart + app.job.durationHours * 60 * 60 * 1000;

          if (hasTimeConflict(targetStart, targetEnd, appStart, appEnd)) {
            throw new BadRequestException(
              'Conflito de agenda: você já possui um bico aprovado neste horário (respeitando o intervalo mínimo de 1 hora).',
            );
          }
        }
      }

      const application = await this.applicationsRepository.create({
        userId,
        jobId,
      });

      this.tracer
        ?.counter('hubb.applications.created', {
          description: 'Total job applications created',
        })
        .increment();

      this.client.emit('application_created', {
        applicationId: application.id,
        jobId,
        userId,
      });

      try {
        await this.redis.del(`job:detail:${jobId}`);
      } catch (e) {
        this.logger.error(
          `[Redis Error] Failed to invalidate cache for job:detail:${jobId}`,
          (e as Error)?.stack,
        );
      }

      return application;
    };

    return this.tracer
      ? this.tracer.createSpan('applications.apply', run)
      : run();
  }

  async checkConflicts(
    jobId: string,
    userId: string,
  ): Promise<{ hasConflict: boolean; message?: string }> {
    const job = await this.jobsRepository.findById(jobId);
    if (!job || !job.executionDate || !job.durationHours) {
      return { hasConflict: false };
    }

    const targetStart = job.executionDate.getTime();
    const targetEnd = targetStart + job.durationHours * 60 * 60 * 1000;

    const overlappingApps = await this.prisma.application.findMany({
      where: {
        userId,
        status: 'APPROVED',
        job: {
          executionDate: { not: null },
          durationHours: { not: null },
        },
      },
      include: { job: true },
    });

    for (const app of overlappingApps) {
      if (!app.job.executionDate || !app.job.durationHours) continue;
      const appStart = app.job.executionDate.getTime();
      const appEnd = appStart + app.job.durationHours * 60 * 60 * 1000;

      if (hasTimeConflict(targetStart, targetEnd, appStart, appEnd)) {
        return {
          hasConflict: true,
          message:
            'Você já possui um bico aprovado neste horário (respeitando o intervalo mínimo de 1 hora).',
        };
      }
    }

    return { hasConflict: false };
  }

  async getUserApplications(userId: string, page?: unknown, limit?: unknown) {
    const { skip, take } = parsePagination(page, limit, {
      defaultLimit: 100,
      maxLimit: 100,
    });
    return this.prisma.application.findMany({
      where: { userId },
      skip,
      take,
      include: {
        job: {
          include: {
            company: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async cancelApplication(applicationId: string, userId: string) {
    const application = await this.prisma.application.findUnique({
      where: { id: applicationId },
      include: {
        job: { include: { company: { include: { account: true } } } },
        user: true,
      },
    });

    if (!application) {
      throw new NotFoundException('Candidatura não encontrada');
    }

    if (application.userId !== userId) {
      throw new ForbiddenException(
        'Você não tem permissão para cancelar esta candidatura',
      );
    }

    if (
      application.status === 'CANCELLED' ||
      application.status === 'REJECTED'
    ) {
      throw new BadRequestException(
        'Esta candidatura já foi cancelada ou rejeitada',
      );
    }

    const wasApproved = application.status === 'APPROVED';

    const runTransaction =
      typeof (this.prisma as any).$transaction === 'function'
        ? (fn: (tx: any) => Promise<any>) => this.prisma.$transaction(fn)
        : (fn: (tx: any) => Promise<any>) => fn(this.prisma);

    const updated = await runTransaction(async (tx: any) => {
      // Persist penalty as a Review so future review recalculations never wipe it out
      if (wasApproved && application.job.executionDate) {
        const now = Date.now();
        const executionTime = new Date(application.job.executionDate).getTime();
        const hoursDiff = (executionTime - now) / (1000 * 60 * 60);

        if (hoursDiff < 24) {
          const penaltyComment =
            hoursDiff <= 0
              ? 'Penalidade automática: cancelamento após início do serviço'
              : 'Penalidade automática: cancelamento em cima da hora (<24h)';

          if (typeof tx.review?.upsert === 'function') {
            await tx.review.upsert({
              where: {
                applicationId_direction: {
                  applicationId,
                  direction: 'COMPANY_TO_USER',
                },
              },
              update: { rating: 1, comment: penaltyComment },
              create: {
                applicationId,
                direction: 'COMPANY_TO_USER',
                rating: 1,
                comment: penaltyComment,
              },
            });

            const agg = await tx.review.aggregate({
              where: {
                direction: 'COMPANY_TO_USER',
                application: { userId },
              },
              _avg: { rating: true },
              _count: { rating: true },
            });

            await tx.user.update({
              where: { id: userId },
              data: {
                averageRating: agg._avg.rating || 0,
                reviewCount: agg._count.rating || 0,
              },
            });
          } else {
            const penalty = hoursDiff < 5 ? 1.5 : 1.0;
            const newRating = Math.max(
              0,
              application.user.averageRating - penalty,
            );
            await tx.user.update({
              where: { id: userId },
              data: { averageRating: newRating },
            });
          }
        }
      }

      return tx.application.update({
        where: { id: applicationId },
        data: { status: 'CANCELLED' },
      });
    });

    if (wasApproved) {
      await this.standbyPromotionService.promoteNextStandby(application.jobId);
    }

    this.client.emit('application_cancelled', {
      applicationId,
      jobId: application.jobId,
      jobTitle: application.job.title,
      companyEmail: application.job.company?.account?.email,
      userId,
    });

    try {
      await this.redis.del(`job:detail:${application.jobId}`);
      if (typeof (this.redis as any).incr === 'function') {
        await this.redis.incr('job:list:version');
      }
    } catch (e) {
      this.logger.error(
        `[Redis Error] Failed to invalidate cache for job:detail:${application.jobId}`,
        (e as Error)?.stack,
      );
    }

    return updated;
  }
}
