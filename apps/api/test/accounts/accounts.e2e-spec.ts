import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { describe, it, beforeEach, afterEach, vi } from 'vitest';
import { AppModule } from '../../src/app.module';
import { JwtAuthGuard } from '../../src/guards/jwt-auth.guard';
import { PrismaService } from '../../src/infra/prisma/prisma.service';
import * as bcrypt from 'bcrypt';

vi.mock('bcrypt', () => ({
  compare: vi.fn().mockResolvedValue(true),
  hash: vi.fn().mockResolvedValue('hashed-new'),
  hashSync: vi.fn().mockReturnValue('hashed-new'),
}));

describe('AccountsController (e2e)', () => {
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
        account: {
          findUnique: vi
            .fn()
            .mockResolvedValue({ id: 'account-123', password: 'old-password' }),
          update: vi.fn().mockResolvedValue({ id: 'account-123' }),
        },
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

    (bcrypt.compare as any).mockResolvedValue(true);
    (bcrypt.hash as any).mockResolvedValue('hashed-new');

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    if (app) {
      await app.close();
    }
  });

  it('/accounts/me/password (PATCH)', () => {
    return request(app.getHttpServer())
      .patch('/accounts/me/password')
      .send({ currentPassword: 'old-password', newPassword: 'new-password' })
      .expect(200);
  });
});
