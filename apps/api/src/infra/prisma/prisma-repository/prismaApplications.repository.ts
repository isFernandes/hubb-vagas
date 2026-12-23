import { Injectable } from '@nestjs/common';
import type { Application } from '../generated/client';
import { ApplicationsRepository } from 'src/repositories/applications.repository';
import { PrismaService } from '../prisma.service';

@Injectable()
export class PrismaApplicationsRepository implements ApplicationsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(data: { userId: string; jobId: string }): Promise<Application> {
    return this.prisma.application.create({
      data: {
        userId: data.userId,
        jobId: data.jobId,
      },
    });
  }

  async findByUserAndJob(
    userId: string,
    jobId: string,
  ): Promise<Application | null> {
    return this.prisma.application.findFirst({
      where: {
        userId,
        jobId,
      },
    });
  }
}
