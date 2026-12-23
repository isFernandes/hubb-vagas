import { Module, Global, Inject, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { LockService } from './lock.service';
import { SessionStoreService } from './session-store.service';

@Global()
@Module({
  providers: [
    {
      provide: 'REDIS_CLIENT',
      useFactory: (configService: ConfigService) => {
        return new Redis(
          configService.get<string>('REDIS_URL') || 'redis://localhost:6379',
        );
      },
      inject: [ConfigService],
    },
    LockService,
    SessionStoreService,
  ],
  exports: ['REDIS_CLIENT', LockService, SessionStoreService],
})
export class RedisModule implements OnModuleDestroy {
  constructor(@Inject('REDIS_CLIENT') private readonly redis: Redis) {}

  async onModuleDestroy() {
    if (typeof this.redis.quit === 'function') {
      await this.redis.quit().catch(() => {});
    }
  }
}
