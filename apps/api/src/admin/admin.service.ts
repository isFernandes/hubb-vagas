import {
  Injectable,
  Inject,
  NotFoundException,
  ConflictException,
  BadRequestException,
  Logger,
  Optional,
} from '@nestjs/common';
import Redis from 'ioredis';
import { PrismaService } from '../infra/prisma/prisma.service';
import { AccountStatus } from '../infra/prisma/generated/client';
import * as bcrypt from 'bcrypt';
import { ClientProxy } from '@nestjs/microservices';
import { StandbyPromotionService } from '../applications/standby-promotion.service';
import { parsePagination } from '../utils/pagination.util';
import { SessionStoreService } from '../infra/redis/session-store.service';

@Injectable()
export class AdminService {
  private readonly logger = new Logger(AdminService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject('REDIS_CLIENT') private readonly redis: Redis,
    @Inject('RMQ_CLIENT') private readonly client: ClientProxy,
    private readonly standbyPromotionService: StandbyPromotionService,
    @Optional() private readonly sessionStore?: SessionStoreService,
  ) {}

  async getDashboardMetrics() {
    const cacheKey = 'admin:dashboard:metrics';
    try {
      const cached = await this.redis.get(cacheKey);
      if (cached) return JSON.parse(cached);
    } catch (e) {
      this.logger.warn(
        'Failed to read admin dashboard metrics from Redis',
        (e as Error)?.message,
      );
    }

    try {
      const last7Days = Array.from({ length: 7 }).map((_, i) => {
        const d = new Date();
        d.setDate(d.getDate() - (6 - i));
        const start = new Date(d.setHours(0, 0, 0, 0));
        const end = new Date(d.setHours(23, 59, 59, 999));
        return { start, end };
      });

      const rangeStart = last7Days[0].start;
      const rangeEnd = last7Days[last7Days.length - 1].end;

      const [
        totalUsers,
        totalCompanies,
        totalJobs,
        totalApplications,
        transactionsSum,
        recentTransactions,
        baseUsersCount,
        recentUserAccounts,
        recentJobs,
      ] = await Promise.all([
        this.prisma.user.count(),
        this.prisma.company.count(),
        this.prisma.job.count(),
        this.prisma.application.count(),
        this.prisma.transaction.aggregate({
          _sum: {
            amountCents: true,
            feeCents: true,
          },
          where: {
            status: 'APPROVED',
          },
        }),
        this.prisma.transaction.findMany({
          orderBy: { createdAt: 'desc' },
          take: 5,
          include: {
            job: true,
          },
        }),
        this.prisma.account.count({
          where: {
            role: 'USER',
            created_at: { lt: rangeStart },
          },
        }),
        this.prisma.account.findMany({
          where: {
            role: 'USER',
            created_at: { gte: rangeStart, lte: rangeEnd },
          },
          select: { created_at: true },
        }),
        this.prisma.job.findMany({
          where: {
            createdAt: { gte: rangeStart, lte: rangeEnd },
          },
          select: { createdAt: true },
        }),
      ]);

      let cumulativeUsers = baseUsersCount;
      const usersOverTime = last7Days.map((day) => {
        const addedToday = recentUserAccounts.filter((acc) => {
          const ts = new Date(acc.created_at).getTime();
          return ts >= day.start.getTime() && ts <= day.end.getTime();
        }).length;
        cumulativeUsers += addedToday;
        return {
          name: `${String(day.start.getDate()).padStart(2, '0')}/${String(day.start.getMonth() + 1).padStart(2, '0')}`,
          count: cumulativeUsers,
        };
      });

      const jobsOverTime = last7Days.map((day) => ({
        name: `${String(day.start.getDate()).padStart(2, '0')}/${String(day.start.getMonth() + 1).padStart(2, '0')}`,
        count: recentJobs.filter((j) => {
          const ts = new Date(j.createdAt).getTime();
          return ts >= day.start.getTime() && ts <= day.end.getTime();
        }).length,
      }));

      const metrics = {
        totalUsers,
        totalCompanies,
        totalJobs,
        totalApplications,
        totalGmvCents: transactionsSum._sum.amountCents || 0,
        totalFeeRevenueCents: transactionsSum._sum.feeCents || 0,
        recentTransactions: recentTransactions.map((tx) => ({
          id: tx.id,
          amountCents: tx.amountCents,
          feeCents: tx.feeCents,
          status: tx.status,
          createdAt: tx.createdAt,
          jobTitle: tx.job.title,
        })),
        usersOverTime,
        jobsOverTime,
      };

      await this.redis.setex(cacheKey, 30, JSON.stringify(metrics)); // Temporarily 30 seconds
      return metrics;
    } catch (e) {
      this.logger.error(
        'Failed to compute admin dashboard metrics',
        (e as Error)?.stack,
      );
      throw e;
    }
  }

  private sanitizeAccount(account: any) {
    if (!account) return account;
    const { password: _password, ...safe } = account;
    return safe;
  }

  private async revokeUserSessions(accountId: string): Promise<number> {
    const store = this.sessionStore ?? new SessionStoreService(this.redis);
    return store.revokeAllByAccountId(accountId);
  }

  async revokeAccountSessions(accountId: string) {
    const account = await this.prisma.account.findUnique({
      where: { id: accountId },
    });
    if (!account) throw new NotFoundException('Account not found');

    const revokedCount = await this.revokeUserSessions(accountId);
    return {
      message: 'Sessões revogadas com sucesso.',
      revokedCount,
    };
  }

  async getUsers(page: number, limit: number, search: string) {
    const { page: safePage, limit: safeLimit, skip, take } = parsePagination(
      page,
      limit,
      { defaultLimit: 10, maxLimit: 100 },
    );

    const where = search
      ? {
          OR: [
            { email: { contains: search, mode: 'insensitive' as any } },
            { user: { name: { contains: search, mode: 'insensitive' as any } } },
            { user: { cpf: { contains: search, mode: 'insensitive' as any } } },
            {
              company: {
                name: { contains: search, mode: 'insensitive' as any },
              },
            },
            {
              company: {
                cnpj: { contains: search, mode: 'insensitive' as any },
              },
            },
          ],
        }
      : {};

    const [data, total] = await Promise.all([
      this.prisma.account.findMany({
        where,
        skip,
        take,
        include: {
          user: true,
          company: true,
        },
        orderBy: { created_at: 'desc' },
      }),
      this.prisma.account.count({ where }),
    ]);

    return {
      data: data.map((account) => this.sanitizeAccount(account)),
      total,
      page: safePage,
      limit: safeLimit,
    };
  }

  async getUserAuditLogs(accountId: string) {
    return this.prisma.accountAuditLog.findMany({
      where: { accountId },
      include: {
        admin: {
          select: { id: true, email: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async updateUserStatus(
    id: string,
    newStatus: AccountStatus,
    reason: string,
    adminId: string,
  ) {
    const account = await this.prisma.account.findUnique({ where: { id } });
    if (!account) throw new NotFoundException('Account not found');

    const result = await this.prisma.$transaction([
      this.prisma.account.update({
        where: { id },
        data: { status: newStatus },
      }),
      this.prisma.accountAuditLog.create({
        data: {
          accountId: id,
          adminId,
          previousStatus: account.status,
          newStatus,
          reason,
        },
      }),
    ]);

    if (newStatus === 'SUSPENDED' || newStatus === 'BANNED') {
      await this.revokeUserSessions(id);
    }

    return this.sanitizeAccount(result[0]);
  }

  async getReports(page: number, limit: number, status: string) {
    const { page: safePage, limit: safeLimit, skip, take } = parsePagination(
      page,
      limit,
      { defaultLimit: 10, maxLimit: 100 },
    );

    const where = status ? { status: status as any } : {};

    const [data, total] = await Promise.all([
      this.prisma.report.findMany({
        where,
        skip,
        take,
        include: {
          reporter: { include: { user: true, company: true } },
          reportedAccount: { include: { user: true, company: true } },
          reportedJob: true,
          resolvedBy: { include: { user: true, company: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.report.count({ where }),
    ]);

    const sanitizedData = data.map((report) => ({
      ...report,
      reporter: this.sanitizeAccount(report.reporter),
      reportedAccount: this.sanitizeAccount(report.reportedAccount),
      resolvedBy: this.sanitizeAccount(report.resolvedBy),
    }));

    return { data: sanitizedData, total, page: safePage, limit: safeLimit };
  }

  async resolveReport(
    id: string,
    status: string,
    notes: string,
    adminId: string,
  ) {
    const report = await this.prisma.report.findUnique({ where: { id } });
    if (!report) throw new NotFoundException('Report not found');

    if (
      status === 'RESOLVED' &&
      report.status !== 'RESOLVED' &&
      report.type === 'NO_SHOW' &&
      report.reportedAccountId &&
      report.reportedJobId
    ) {
      const user = await this.prisma.user.findUnique({
        where: { account_id: report.reportedAccountId },
        include: { account: true },
      });

      if (user) {
        const app = await this.prisma.application.findFirst({
          where: { jobId: report.reportedJobId, userId: user.id },
        });

        if (app) {
          const activeNoShows = await this.prisma.report.count({
            where: {
              reportedAccountId: report.reportedAccountId,
              type: 'NO_SHOW',
              status: 'RESOLVED',
            },
          });

          const needsSuspension =
            activeNoShows + 1 >= 3 && user.account.status !== 'SUSPENDED';

          await this.prisma.$transaction(async (tx) => {
            await tx.report.update({
              where: { id },
              data: {
                status: status as any,
                resolutionNotes: notes,
                resolvedById: adminId,
              },
            });

            await tx.review.upsert({
              where: {
                applicationId_direction: {
                  applicationId: app.id,
                  direction: 'COMPANY_TO_USER',
                },
              },
              update: {
                rating: 1,
                comment: 'Penalidade automática por ausência (No-Show)',
              },
              create: {
                applicationId: app.id,
                direction: 'COMPANY_TO_USER',
                rating: 1,
                comment: 'Penalidade automática por ausência (No-Show)',
              },
            });

            if (typeof tx.application?.update === 'function') {
              await tx.application.update({
                where: { id: app.id },
                data: { status: 'CANCELLED' },
              });
            }

            if (typeof tx.review?.aggregate === 'function') {
              const agg = await tx.review.aggregate({
                where: {
                  direction: 'COMPANY_TO_USER',
                  application: { userId: user.id },
                },
                _avg: { rating: true },
                _count: { rating: true },
              });
              await tx.user.update({
                where: { id: user.id },
                data: {
                  averageRating: agg._avg.rating || 0,
                  reviewCount: agg._count.rating || 0,
                },
              });
            }

            if (needsSuspension) {
              await tx.account.update({
                where: { id: report.reportedAccountId! },
                data: { status: 'SUSPENDED' },
              });
              await tx.accountAuditLog.create({
                data: {
                  accountId: report.reportedAccountId!,
                  adminId,
                  previousStatus: user.account.status,
                  newStatus: 'SUSPENDED',
                  reason:
                    'Suspensão automática: 3 ou mais denúncias de No-Show confirmadas.',
                },
              });
            }
          });

          if (needsSuspension) {
            await this.revokeUserSessions(report.reportedAccountId!);
          }

          await this.standbyPromotionService.promoteNextStandby(
            report.reportedJobId,
          );

          return this.prisma.report.findUnique({ where: { id } });
        }
      }
    }

    return this.prisma.report.update({
      where: { id },
      data: {
        status: status as any,
        resolutionNotes: notes,
        resolvedById: adminId,
      },
    });
  }

  async getSettings() {
    let config = await this.prisma.globalConfig.findFirst();
    if (!config) {
      config = await this.prisma.globalConfig.create({ data: {} });
    }
    return config;
  }

  async updateSettings(
    platformFeePercentage: number,
    minimumJobPriceCents: number,
  ) {
    const config = await this.getSettings();
    return this.prisma.globalConfig.update({
      where: { id: config.id },
      data: { platformFeePercentage, minimumJobPriceCents },
    });
  }

  async createAdmin(email: string, passwordPlain: string) {
    if (!email || !email.includes('@')) {
      throw new BadRequestException('E-mail inválido.');
    }
    if (!passwordPlain || passwordPlain.length < 8) {
      throw new BadRequestException(
        'A senha deve conter pelo menos 8 caracteres.',
      );
    }

    const existing = await this.prisma.account.findUnique({ where: { email } });
    if (existing) throw new ConflictException('Email already in use');

    const passwordHash = await bcrypt.hash(passwordPlain, 10);

    const newAdmin = await this.prisma.account.create({
      data: {
        email,
        password: passwordHash,
        role: 'ADMIN',
        adminProfile: {
          create: {
            name: email.split('@')[0],
          },
        },
      },
      include: {
        adminProfile: true,
      },
    });

    return this.sanitizeAccount(newAdmin);
  }

  async getProfile(accountId: string) {
    return this.prisma.adminProfile.upsert({
      where: { accountId },
      update: {},
      create: {
        accountId,
        name: 'Admin',
      },
    });
  }

  async updateProfile(
    accountId: string,
    data: { name?: string; avatarUrl?: string | null },
  ) {
    return this.prisma.adminProfile.upsert({
      where: { accountId },
      update: data,
      create: {
        accountId,
        name: data.name || 'Admin',
        avatarUrl: data.avatarUrl ?? null,
      },
    });
  }
}
