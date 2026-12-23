import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { CompaniesModule } from './companies/companies.module';
import { UsersModule } from './users/users.module';
import { JobsModule } from './jobs/jobs.module';
import { AuthModule } from './auth/auth.module';
import { PrismaModule } from './infra/prisma/prisma.module';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ObserveModule } from './observe';
import { AccountsModule } from './accounts/accounts.module';
import { ApplicationsModule } from './applications/applications.module';
import { RedisModule } from './infra/redis/redis.module';
import { NotificationsModule } from './notifications/notifications.module';
import { AdminModule } from './admin/admin.module';
import { ReportsModule } from './reports/reports.module';
import { ReviewsModule } from './reviews/reviews.module';
import { PaymentsModule } from './payments/payments.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../../.env'],
    }),
    ObserveModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const appKey = config.get<string>('OBSERVE_APP_KEY');
        const appSecret = config.get<string>('OBSERVE_APP_SECRET');
        const isTest =
          config.get<string>('NODE_ENV') === 'test' ||
          Boolean(process.env.VITEST);
        const enabled =
          !isTest &&
          config.get<string>('OBSERVE_ENABLED') !== 'false' &&
          Boolean(appKey && appSecret);

        return {
          enabled,
          appKey,
          appSecret,
          serviceId:
            config.get<string>('OBSERVE_SERVICE_ID') || 'hubb-vagas',
          serviceVersion:
            config.get<string>('OBSERVE_SERVICE_VERSION') || undefined,
          shutdownFlushTimeout: isTest ? 0 : 2000,
          forwardLogs: true,
          runtimeMetrics: true,
          outgoing: {
            database: true,
            http: true,
          },
          skipSpans: [400, 401, 403, 404],
          spanCollapse: { threshold: 20, keepSlowest: 3 },
          redaction: {
            enabled: true,
            useDefaultPatterns: true,
            keys: [
              'password',
              'token',
              'cpf',
              'cnpj',
              'authorization',
              'x-signature',
            ],
          },
          http: {
            ignore: ['/health'],
            getUserId: (req: any) => req?.user?.id || req?.user?.sub,
            setAttributes: (
              req: any,
            ): Record<string, string | number | boolean> =>
              req?.user?.role
                ? { 'user.role': String(req.user.role) }
                : {},
            capture: {
              slowerThanMs: 1500,
              body: true,
              headers: ['content-type', 'user-agent', 'x-request-id'],
            },
          },
          debug: config.get<string>('OBSERVE_DEBUG') === 'true',
        };
      },
    }),
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot({
      throttlers: [
        {
          ttl: 60000,
          limit: 100,
        },
      ],
      // Sequential unit/E2E tests must never receive 429.
      skipIf: () =>
        process.env.NODE_ENV === 'test' || Boolean(process.env.VITEST),
    }),
    AdminModule,
    NotificationsModule,
    RedisModule,
    PrismaModule,
    AuthModule,
    AccountsModule,
    CompaniesModule,
    UsersModule,
    JobsModule,
    ApplicationsModule,
    ReportsModule,
    ReviewsModule,
    PaymentsModule,
  ],
  controllers: [AppController],
  providers: [AppService, { provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
