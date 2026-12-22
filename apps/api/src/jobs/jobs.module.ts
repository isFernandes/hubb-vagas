import { Module } from '@nestjs/common';
import { JobsService } from './jobs.service';
import { JobsController } from './jobs.controller';
import { JobsRepository } from 'src/repositories/jobs.repository';
import { PrismaJobsRepository } from '../infra/prisma/prisma-repository/prismaJobs.repository';
import { MessagingModule } from '../infra/messaging/messaging.module';
import { JobClosureWorker } from './job-closure.worker';
import { JobExpirationWorker } from './job-expiration.worker';
import { PaymentsModule } from '../payments/payments.module';

@Module({
  imports: [MessagingModule, PaymentsModule],
  controllers: [JobsController, JobClosureWorker],
  providers: [
    JobsService,
    JobExpirationWorker,
    { provide: JobsRepository, useClass: PrismaJobsRepository },
  ],
  exports: [JobsService, JobsRepository],
})
export class JobsModule {}
