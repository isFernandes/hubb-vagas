import {
  Injectable,
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../infra/prisma/prisma.service';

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

    // Create review
    const review = await this.prisma.review.create({
      data: {
        applicationId,
        direction,
        rating,
        comment,
      },
    });

    // Recalculate average
    if (direction === 'COMPANY_TO_USER') {
      await this.updateUserRating(application.userId);
    } else {
      await this.updateCompanyRating(application.job.companyId);
    }

    return review;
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

  async getUserReviews(userId: string) {
    const apps = await this.prisma.application.findMany({
      where: { userId },
      select: { id: true, job: { include: { company: true } } },
    });
    const appIds = apps.map((a) => a.id);

    return this.prisma.review.findMany({
      where: { applicationId: { in: appIds }, direction: 'COMPANY_TO_USER' },
      include: {
        application: { include: { job: { include: { company: true } } } },
      },
    });
  }

  async getCompanyReviews(companyId: string) {
    const jobs = await this.prisma.job.findMany({
      where: { companyId },
      select: { id: true },
    });
    const jobIds = jobs.map((j) => j.id);

    const apps = await this.prisma.application.findMany({
      where: { jobId: { in: jobIds } },
      select: { id: true, user: true },
    });
    const appIds = apps.map((a) => a.id);

    return this.prisma.review.findMany({
      where: { applicationId: { in: appIds }, direction: 'USER_TO_COMPANY' },
      include: { application: { include: { user: true } } },
    });
  }
}
