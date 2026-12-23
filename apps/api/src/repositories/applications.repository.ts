import type { Application } from '../infra/prisma/generated/client';

export abstract class ApplicationsRepository {
  abstract create(data: {
    userId: string;
    jobId: string;
  }): Promise<Application>;
  abstract findByUserAndJob(
    userId: string,
    jobId: string,
  ): Promise<Application | null>;
}
