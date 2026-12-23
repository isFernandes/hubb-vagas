import type { Job, JobStatus, Prisma } from '../infra/prisma/generated/client';

export interface JobListFilters {
  location?: string;
  contractType?: string;
  companyId?: string;
  search?: string;
  status?: JobStatus;
  latitude?: number;
  longitude?: number;
  radius?: number;
  skip?: number;
  take?: number;
}

export abstract class JobsRepository {
  abstract create(data: Prisma.JobUncheckedCreateInput): Promise<Job>;
  abstract findAll(filters?: JobListFilters): Promise<Job[]>;
  abstract findById(id: string): Promise<any>;
  abstract update(
    id: string,
    data: Prisma.JobUncheckedUpdateInput,
  ): Promise<Job>;
  abstract remove(id: string): Promise<void>;
}
