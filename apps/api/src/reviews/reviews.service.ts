import {
  Injectable,
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../infra/prisma/prisma.service';
import { parsePagination } from '../utils/pagination.util';

@Injectable()
export class ReviewsService {
  constructor(private prisma: PrismaService) {}

  async submitReview(
    applicationId: string,
    rating: number,
    comment: string,
    reviewerId: string,
    role: 'USER' | 'COMPANY',
  ) {
    const direction =
      role === 'COMPANY' ? 'COMPANY_TO_USER' : 'USER_TO_COMPANY';

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw new BadRequestException(
        'A nota deve ser um número inteiro entre 1 e 5.',
      );
    }

    const application = await this.prisma.application.findUnique({
      where: { id: applicationId },
      include: { job: true },
    });

    if (!application) {
      throw new BadRequestException('Application not found');
    }

    const canReviewJob =
      application.job.status === 'CLOSED_HIRED' ||
      application.job.positionsAvailable > 1;

    if (application.status !== 'APPROVED' || !canReviewJob) {
      throw new BadRequestException(
        'Application must be APPROVED and Job must be CLOSED_HIRED (or multi-position)',
      );
    }

    // Verify ownership
    if (role === 'COMPANY' && application.job.companyId !== reviewerId) {
      throw new ForbiddenException('Not authorized');
    }
    if (role === 'USER' && application.userId !== reviewerId) {
      throw new ForbiddenException('Not authorized');
    }

    const existingReview = await this.prisma.review.findUnique({
      where: {
        applicationId_direction: {
          applicationId,
          direction,
        },
      },
    });

    if (existingReview) {
      throw new ConflictException('Review already exists');
    }

    const runTransaction =
      typeof (this.prisma as any).$transaction === 'function'
        ? (fn: (tx: any) => Promise<any>) => this.prisma.$transaction(fn)
        : (fn: (tx: any) => Promise<any>) => fn(this.prisma);

    return runTransaction(async (tx: any) => {
      const review = await tx.review.create({
        data: {
          applicationId,
          direction,
          rating,
          comment,
        },
      });

      if (direction === 'COMPANY_TO_USER') {
        const agg = await tx.review.aggregate({
          where: {
            direction: 'COMPANY_TO_USER',
            application: { userId: application.userId },
          },
          _avg: { rating: true },
          _count: { rating: true },
        });
        await tx.user.update({
          where: { id: application.userId },
          data: {
            reviewCount: agg._count.rating || 0,
            averageRating: agg._avg.rating || 0,
          },
        });
      } else {
        const agg = await tx.review.aggregate({
          where: {
            direction: 'USER_TO_COMPANY',
            application: { job: { companyId: application.job.companyId } },
          },
          _avg: { rating: true },
          _count: { rating: true },
        });
        await tx.company.update({
          where: { id: application.job.companyId },
          data: {
            reviewCount: agg._count.rating || 0,
            averageRating: agg._avg.rating || 0,
          },
        });
      }

      return review;
    });
  }

  async recalculateUserRating(userId: string) {
    const agg = await this.prisma.review.aggregate({
      where: {
        direction: 'COMPANY_TO_USER',
        application: { userId },
      },
      _avg: { rating: true },
      _count: { rating: true },
    });

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        reviewCount: agg._count.rating || 0,
        averageRating: agg._avg.rating || 0,
      },
    });
  }

  private async updateUserRating(userId: string) {
    await this.recalculateUserRating(userId);
  }

  private async updateCompanyRating(companyId: string) {
    const agg = await this.prisma.review.aggregate({
      where: {
        direction: 'USER_TO_COMPANY',
        application: { job: { companyId } },
      },
      _avg: { rating: true },
      _count: { rating: true },
    });

    await this.prisma.company.update({
      where: { id: companyId },
      data: {
        reviewCount: agg._count.rating || 0,
        averageRating: agg._avg.rating || 0,
      },
    });
  }

  async getUserReviews(userId: string, page?: unknown, limit?: unknown) {
    const { skip, take } = parsePagination(page, limit, {
      defaultLimit: 100,
      maxLimit: 100,
    });
    return this.prisma.review.findMany({
      where: {
        direction: 'COMPANY_TO_USER',
        application: { userId },
      },
      skip,
      take,
      include: {
        application: {
          select: {
            id: true,
            jobId: true,
            job: {
              select: {
                id: true,
                title: true,
                company: {
                  select: {
                    id: true,
                    name: true,
                    avatarUrl: true,
                    averageRating: true,
                    reviewCount: true,
                  },
                },
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getCompanyReviews(companyId: string, page?: unknown, limit?: unknown) {
    const { skip, take } = parsePagination(page, limit, {
      defaultLimit: 100,
      maxLimit: 100,
    });
    return this.prisma.review.findMany({
      where: {
        direction: 'USER_TO_COMPANY',
        application: { job: { companyId } },
      },
      skip,
      take,
      include: {
        application: {
          select: {
            id: true,
            jobId: true,
            user: {
              select: {
                id: true,
                name: true,
                avatarUrl: true,
                averageRating: true,
                reviewCount: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }
}
