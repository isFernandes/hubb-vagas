import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { describe, it, beforeEach, afterEach, vi } from 'vitest';
import { AppModule } from '../../src/app.module';
import { JwtAuthGuard } from '../../src/guards/jwt-auth.guard';
import { PrismaService } from '../../src/infra/prisma/prisma.service';

describe('CompaniesController (e2e)', () => {
  let app: INestApplication;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (context: any) => {
          const req = context.switchToHttp().getRequest();
          req.user = {
            id: 'account-123',
            profileId: 'company-123',
            role: 'COMPANY',
          };
          return true;
        },
      })
      .overrideProvider(PrismaService)
      .useValue({
        company: { update: vi.fn().mockResolvedValue({ id: 'company-123' }) },
        onModuleInit: vi.fn(),
        onModuleDestroy: vi.fn(),
      })
      .overrideProvider('REDIS_CLIENT')
      .useValue({
        get: vi.fn().mockResolvedValue(null),
        setex: vi.fn().mockResolvedValue('OK'),
        del: vi.fn().mockResolvedValue(1),
        scan: vi.fn().mockResolvedValue(['0', []]),
        quit: vi.fn().mockResolvedValue('OK'),
      })
      .overrideProvider('RMQ_CLIENT')
      .useValue({ emit: vi.fn(), close: vi.fn() })
      .overrideProvider('ACCOUNTS_SERVICE')
      .useValue({ emit: vi.fn(), close: vi.fn() })
      .compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    if (app) {
      await app.close();
    }
  });

  it('/companies/me (PATCH)', () => {
    return request(app.getHttpServer())
      .patch('/companies/me')
      .send({ name: 'Test Company', contact: 'New contact' })
      .expect(200);
  });
});
