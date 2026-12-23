import { Inject, Injectable } from '@nestjs/common';
import type Redis from 'ioredis';

@Injectable()
export class SessionStoreService {
  constructor(@Inject('REDIS_CLIENT') private readonly redis: Redis) {}

  async scanKeys(pattern: string): Promise<string[]> {
    if (typeof this.redis.scan === 'function') {
      let cursor = '0';
      const keys: string[] = [];
      do {
        const [nextCursor, matchedKeys] = await this.redis.scan(
          cursor,
          'MATCH',
          pattern,
          'COUNT',
          100,
        );
        cursor = nextCursor;
        if (matchedKeys?.length) {
          keys.push(...matchedKeys);
        }
      } while (cursor !== '0');
      return Array.from(new Set(keys));
    }

    if (typeof this.redis.keys === 'function') {
      return this.redis.keys(pattern);
    }

    return [];
  }

  async revokeAllByAccountId(
    accountId: string,
    exceptJti?: string,
  ): Promise<number> {
    const pattern = `user:sessions:${accountId}:*`;
    const keys = await this.scanKeys(pattern);
    const keysToDelete = exceptJti
      ? keys.filter((key) => key !== `user:sessions:${accountId}:${exceptJti}`)
      : keys;

    if (keysToDelete.length > 0) {
      await this.redis.del(...keysToDelete);
    }
    return keysToDelete.length;
  }
}
