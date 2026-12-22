import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { describe, it, beforeEach, afterEach, vi } from 'vitest';
import { AppModule } from '../../src/app.module';
import { JwtAuthGuard } from '../../src/guards/jwt-auth.guard';
import { PrismaService } from '../../src/infra/prisma/prisma.service';

describe('UsersController (e2e)', () => {
  let app: INestApplication;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (context: any) => {
          const req = context.switchToHttp().getRequest();
          req.user = { id: 'account-123', profileId: 'user-123', role: 'USER' };
          return true;
        },
      })
      .overrideProvider(PrismaService)
      .useValue({
        user: { update: vi.fn().mockResolvedValue({ id: 'user-123' }) },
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

  it('/users/me (PATCH)', () => {
    return request(app.getHttpServer())
      .patch('/users/me')
      .send({ name: 'Test User', bio: 'New bio' })
      .expect(200);
  });
});
