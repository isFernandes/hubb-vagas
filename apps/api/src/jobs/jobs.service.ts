import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  Inject,
  Logger,
} from '@nestjs/common';
import { JobsRepository } from '../repositories/jobs.repository';
import { JobStatusHistoryRepository } from '../repositories/jobStatusHistory.repository';
import { JobStatus } from '../infra/prisma/generated/client';
import { Role } from '../decorators/role.enum';
import { ClientProxy } from '@nestjs/microservices';
import { Redis } from 'ioredis';
import { PrismaService } from '../infra/prisma/prisma.service';
import { PaymentsService } from '../payments/payments.service';
import { parsePagination } from '../utils/pagination.util';

@Injectable()
export class JobsService {
  private readonly logger = new Logger(JobsService.name);

  constructor(
    private readonly jobsRepository: JobsRepository,
    private readonly statusHistoryRepository: JobStatusHistoryRepository,
    @Inject('RMQ_CLIENT') private readonly client: ClientProxy,
    @Inject('REDIS_CLIENT') private readonly redis: Redis,
    private readonly prisma: PrismaService,
    private readonly paymentsService: PaymentsService,
  ) {}

  private async invalidateListCaches() {
    try {
      if (typeof (this.redis as any).incr === 'function') {
        await this.redis.incr('job:list:version');
      } else if (typeof this.redis.keys === 'function') {
        const keys = await this.redis.keys('job:list:*');
        if (keys.length > 0) {
          await this.redis.del(...keys);
        }
      }
    } catch (e) {
      this.logger.error(
        '[Redis Error] Failed to invalidate job lists cache',
        (e as Error)?.stack,
      );
    }
  }

  async create(data: any, companyId: string, accountId: string) {
    const config = await this.prisma.globalConfig.findFirst();
    const minPrice = config ? config.minimumJobPriceCents : 5000;

    if (data.paymentAmountCents < minPrice) {
      throw new ForbiddenException(
        `O valor mínimo para uma vaga é de R$ ${(minPrice / 100).toFixed(2).replace('.', ',')}`,
      );
    }

    const initialStatus =
      data.status === JobStatus.DRAFT ? JobStatus.DRAFT : JobStatus.PUBLISHED;

    const job = await this.jobsRepository.create({
      ...data,
      companyId,
      status: initialStatus,
    });

    await this.statusHistoryRepository.create({
      jobId: job.id,
      status: initialStatus,
      changedById: accountId,
      reason:
        initialStatus === JobStatus.DRAFT
          ? 'Status inicial como DRAFT'
          : 'Status inicial como PUBLISHED (Criação direta)',
    });

    await this.invalidateListCaches();

    return job;
  }

  async findAll(filters?: {
    location?: string;
    contractType?: string;
    companyId?: string;
    search?: string;
    status?: any;
    latitude?: number;
    longitude?: number;
    radius?: number;
    page?: unknown;
    limit?: unknown;
  }) {
    const { page, limit, skip, take } = parsePagination(
      filters?.page,
      filters?.limit,
      { defaultLimit: 100, maxLimit: 100 },
    );
    const repoFilters = { ...filters, skip, take };

    const hasGeoFilter =
      filters?.latitude !== undefined &&
      filters?.longitude !== undefined &&
      filters?.radius !== undefined;

    if (hasGeoFilter) {
      return this.jobsRepository.findAll(repoFilters);
    }

    let version = '1';
    try {
      version = (await this.redis.get('job:list:version')) || '1';
    } catch {
      version = '1';
    }

    const cacheFilters: Record<string, unknown> = { ...filters, page, limit };
    const sortedFilters = Object.keys(cacheFilters)
      .sort()
      .reduce((acc: Record<string, unknown>, key) => {
        acc[key] = cacheFilters[key];
        return acc;
      }, {});

    const filterString = JSON.stringify(sortedFilters);
    const filtersHash = Buffer.from(filterString).toString('base64');
    const cacheKey = `job:list:v${version}:${filtersHash}`;

    try {
      const cached = await this.redis.get(cacheKey);
      if (cached) {
        return JSON.parse(cached);
      }
    } catch (e) {
      this.logger.error(
        `[Redis Error] Failed to get cache for ${cacheKey}`,
        (e as Error)?.stack,
      );
    }

    const data = await this.jobsRepository.findAll(repoFilters);

    try {
      await this.redis.setex(cacheKey, 30, JSON.stringify(data)); // Temporarily 30 seconds
    } catch (e) {
      this.logger.error(
        `[Redis Error] Failed to set cache for ${cacheKey}`,
        (e as Error)?.stack,
      );
    }

    return data;
  }

  private sanitizeUser(user: any) {
    if (!user) return user;
    const { cpf: _cpf, latitude: _lat, longitude: _lng, ...safeUser } = user;
    return safeUser;
  }

  private async fetchRawJob(id: string) {
    const cacheKey = `job:detail:${id}`;

    try {
      const cached = await this.redis.get(cacheKey);
      if (cached) {
        return JSON.parse(cached);
      }
    } catch (e) {
      this.logger.error(
        `[Redis Error] Failed to get cache for ${cacheKey}`,
        (e as Error)?.stack,
      );
    }

    const job = await this.jobsRepository.findById(id);
    if (!job) {
      throw new NotFoundException('Vaga não encontrada');
    }

    try {
      await this.redis.setex(cacheKey, 30, JSON.stringify(job)); // Temporarily 30 seconds
    } catch (e) {
      this.logger.error(
        `[Redis Error] Failed to set cache for ${cacheKey}`,
        (e as Error)?.stack,
      );
    }

    return job;
  }

  async findOne(
    id: string,
    requester?: { id: string; role: string; profileId?: string },
  ) {
    const job = await this.fetchRawJob(id);

    const isOwnerOrAdmin =
      requester &&
      (requester.role === Role.Admin ||
        (requester.role === Role.Company &&
          requester.profileId === job.companyId));

    const allApplications = Array.isArray(job.applications)
      ? job.applications
      : [];
    const approvedCount = allApplications.filter(
      (a: any) => a.status === 'APPROVED',
    ).length;

    const safeCompany = job.company
      ? {
          id: job.company.id,
          name: job.company.name,
          avatarUrl: job.company.avatarUrl,
          contact: job.company.contact,
          averageRating: job.company.averageRating,
          reviewCount: job.company.reviewCount,
        }
      : job.company;

    if (!isOwnerOrAdmin) {
      if (job.status === JobStatus.DRAFT) {
        throw new NotFoundException('Vaga não encontrada');
      }

      const {
        applications: _apps,
        transactions: _txs,
        ...publicJob
      } = job;

      const ownApplications =
        requester?.role === Role.User && requester.profileId
          ? allApplications
              .filter((a: any) => a.userId === requester.profileId)
              .map((a: any) => ({
                ...a,
                user: this.sanitizeUser(a.user),
              }))
          : [];

      return {
        ...publicJob,
        company: safeCompany,
        approvedCount,
        applications: ownApplications,
      };
    }

    return {
      ...job,
      company: safeCompany,
      approvedCount,
      applications: allApplications.map((a: any) => ({
        ...a,
        user: this.sanitizeUser(a.user),
      })),
    };
  }

  async update(
    id: string,
    data: any,
    companyId: string,
    accountId: string,
    isAdmin = false,
  ) {
    const job = await this.fetchRawJob(id);

    if (job.companyId !== companyId && !isAdmin) {
      throw new ForbiddenException(
        'Você não tem permissão para alterar esta vaga',
      );
    }

    if (data.paymentAmountCents !== undefined) {
      const config = await this.prisma.globalConfig.findFirst();
      const minPrice = config ? config.minimumJobPriceCents : 5000;
      if (data.paymentAmountCents < minPrice) {
        throw new ForbiddenException(
          `O valor mínimo para uma vaga é de R$ ${(minPrice / 100).toFixed(2).replace('.', ',')}`,
        );
      }
    }

    if (data.positionsAvailable !== undefined) {
      const approvedCount = await this.prisma.application.count({
        where: { jobId: id, status: 'APPROVED' },
      });

      if (data.positionsAvailable < approvedCount) {
        throw new BadRequestException(
          'Não é possível reduzir o número de vagas abaixo do total de contratações existentes.',
        );
      }
    }

    if (!isAdmin && data.status && data.status !== job.status) {
      const allowedTransitions = new Set(['DRAFT->PUBLISHED', 'PUBLISHED->DRAFT']);
      if (!allowedTransitions.has(`${job.status}->${data.status}`)) {
        throw new BadRequestException('Transição de status inválida.');
      }
    }

    const updatedJob = await this.jobsRepository.update(id, data);

    if (data.status && data.status !== job.status) {
      await this.statusHistoryRepository.create({
        jobId: id,
        status: data.status,
        changedById: accountId,
        reason: 'Alteração de status via PATCH',
      });
    }

    // Invalidate Caches
    try {
      await this.redis.del(`job:detail:${id}`);
      await this.invalidateListCaches();
    } catch (e) {
      this.logger.error(
        `[Redis Error] Failed to invalidate cache for job:detail:${id}`,
        (e as Error)?.stack,
      );
    }

    return updatedJob;
  }

  async remove(id: string, companyId: string, isAdmin = false) {
    const job = await this.fetchRawJob(id);

    if (job.companyId !== companyId && !isAdmin) {
      throw new ForbiddenException(
        'Você não tem permissão para excluir esta vaga',
      );
    }

    const txCount = await this.prisma.transaction.count({
      where: { jobId: id },
    });
    if (txCount > 0) {
      throw new BadRequestException(
        'Não é possível excluir uma vaga que possui transações financeiras vinculadas.',
      );
    }

    const result = await this.jobsRepository.remove(id);

    // Invalidate Caches
    try {
      await this.redis.del(`job:detail:${id}`);
      await this.invalidateListCaches();
    } catch (e) {
      this.logger.error(
        `[Redis Error] Failed to invalidate cache for job:detail:${id}`,
        (e as Error)?.stack,
      );
    }

    return result;
  }

  async approveApplication(jobId: string, appId: string, companyId: string) {
    const job = await this.fetchRawJob(jobId);
    if (job.companyId !== companyId) {
      throw new ForbiddenException(
        'Você não tem permissão para alterar esta vaga',
      );
    }

    if (job.status !== JobStatus.PUBLISHED) {
      throw new BadRequestException(
        'Apenas vagas publicadas podem aprovar candidatos.',
      );
    }

    const application = await this.prisma.application.findUnique({
      where: { id: appId },
    });
    if (!application || application.jobId !== jobId) {
      throw new NotFoundException('Candidatura não encontrada para esta vaga.');
    }
    if (
      application.status !== 'APPLIED' &&
      application.status !== 'SCREENING'
    ) {
      throw new BadRequestException(
        'Apenas candidaturas em análise ou aplicadas podem ser aprovadas.',
      );
    }

    const config = await this.prisma.globalConfig.findFirst();
    const minPrice = config ? config.minimumJobPriceCents : 5000;
    const feePct = config ? config.platformFeePercentage : 10.0;
    const price = job.paymentAmountCents
      ? job.paymentAmountCents / 100
      : minPrice / 100;
    const totalAmountCents = Math.round(price * 100);
    const feeCents = Math.round((totalAmountCents * feePct) / 100);

    if (typeof this.prisma.transaction?.findFirst === 'function') {
      const existingPending = await this.prisma.transaction.findFirst({
        where: { jobId, applicationId: appId, status: 'PENDING' },
      });
      if (!existingPending && typeof this.prisma.transaction?.create === 'function') {
        await this.prisma.transaction.create({
          data: {
            jobId,
            applicationId: appId,
            amountCents: totalAmountCents,
            feeCents,
            status: 'PENDING',
          },
        });
      }
    }

    const preference = await this.paymentsService.createPreference(
      jobId,
      appId,
      price,
      job.title,
    );

    if (typeof preference === 'string') {
      return {
        checkoutRequired: true,
        init_point: preference,
        checkoutUrl: preference,
      };
    }

    return {
      checkoutRequired: true,
      ...preference,
    };
  }
}
